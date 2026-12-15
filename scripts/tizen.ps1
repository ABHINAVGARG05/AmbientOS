param(
    [ValidateSet('doctor','package','connect','install','update','launch','debug','uninstall')]
    [string]$Action = 'doctor',
    [string]$Target = $env:TV_TARGET,
    [string]$Profile = $env:TIZEN_PROFILE,
    [string]$Address = $env:TV_IP,
    [string]$SdkRoot = $env:TIZEN_SDK
)
$ErrorActionPreference = 'Stop'
$dist = Join-Path $PSScriptRoot '..\dist'
$unsigned = Join-Path $dist 'AmbientOS-unsigned.wgt'
$signed = Join-Path $dist 'AmbientOS.wgt'
$packageId = 'AmbientOS1'

# The VS Code extension can install both tools without updating PATH.
if (!$SdkRoot -and $env:USERPROFILE) {
    $extensionSdk = Join-Path $env:USERPROFILE '.tizen-extension-platform\server\sdktools\data'
    if (Test-Path -LiteralPath "$extensionSdk\tools\sdb.exe" -PathType Leaf -ErrorAction SilentlyContinue) {
        $SdkRoot = $extensionSdk
    }
}

function Find-BaselineTool([string]$RelativePath) {
    if ($SdkRoot) {
        $path = Join-Path $SdkRoot $RelativePath
        if (Test-Path -LiteralPath $path -PathType Leaf) {
            return (Resolve-Path -LiteralPath $path).Path
        }
    } else {
        $name = Split-Path $RelativePath -Leaf
        $tool = Get-Command $name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($tool) { return $tool.Source }
    }
}

function Invoke-BaselineTool([string]$ToolPath, [string[]]$Arguments) {
    & $ToolPath @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$(Split-Path $ToolPath -Leaf) failed ($LASTEXITCODE)" }
}

function Test-WidgetSignatures([string]$Path) {
    if (!(Test-Path -LiteralPath $Path -PathType Leaf)) { throw "Missing $Path. Run npm run package:tv." }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($Path)
    try {
        foreach ($entry in 'author-signature.xml','signature1.xml','config.xml','index.html') {
            if (!$archive.GetEntry($entry)) { throw "Widget is missing $entry. Check your Samsung profile." }
        }
    } finally { $archive.Dispose() }
}

$tz = Find-BaselineTool 'tools\tizen-core\tz.exe'
$sdb = Find-BaselineTool 'tools\sdb.exe'
$hint = 'Complete Baseline SDK setup in VS Code and set TIZEN_SDK to the SDK folder containing tools. See docs/TIZEN_SETUP.md.'
if ($Action -eq 'doctor') {
    Write-Output "Tizen-Core (tz.exe) = $tz"
    Write-Output "Smart Device Bridge (sdb.exe) = $sdb"
    if (!$tz -or !$sdb) {
        Write-Warning $hint
        exit 1
    }
    Write-Output 'Both tools found. Certificate and TV connection have not been checked.'
    return
}
if ($Action -in 'connect','debug','uninstall','update') {
    if (!$sdb) { throw "Missing sdb.exe. $hint" }
} elseif (!$tz) { throw "Missing tz.exe. $hint" }

if ($Action -eq 'package') {
    if (!$Profile) { throw 'Set TIZEN_PROFILE to your Samsung certificate profile name.' }
    if (!(Test-Path -LiteralPath $unsigned)) { throw 'Run npm run build:tv first.' }
    $pack = @('pack','-t','wgt','-s',$Profile,'-b',$unsigned,'-o',$signed)
    if ($env:TIZEN_PROFILES_PATH) { $pack += @('-p',$env:TIZEN_PROFILES_PATH) }
    Invoke-BaselineTool $tz $pack
    Test-WidgetSignatures $signed
    Write-Output "Widget with signature files = $signed"
    return
}
if ($Action -eq 'connect') {
    if (!$Address) { throw 'Set TV_IP to the TV address.' }
    $serial = if ($Address -match ':\d+$') { $Address } else { "$($Address):26101" }
    # SDB can print a connection error and still exit with code zero.
    & $sdb connect $serial
    $devices = @(Invoke-BaselineTool $sdb @('devices'))
    $devices | Write-Output
    if (!($devices -match "^\s*$([regex]::Escape($serial))\s+device(?:\s|$)")) {
        throw "TV $serial is not connected. Check the TV IP, Developer Mode host PC IPv4, and reboot the TV. See docs/TIZEN_SETUP.md."
    }
    Write-Output "Connected. Use this serial for TV_TARGET = $serial"
    return
}

if (!$Target) { throw 'Set TV_TARGET to the exact serial from sdb devices.' }
switch ($Action) {
    {$_ -in 'install','update'} {
        Test-WidgetSignatures $signed
        if ((Test-Path -LiteralPath $unsigned) -and ((Get-Item $unsigned).LastWriteTimeUtc -gt (Get-Item $signed).LastWriteTimeUtc)) {
            throw 'Newer unsigned build found. Run npm run package:tv before installing.'
        }
        if ($Action -eq 'update') {
            # tz install may uninstall an existing package first. Preserve local pairing.
            $caps = @(Invoke-BaselineTool $sdb @('-s',$Target,'capability'))
            if (!($caps -match '^sdk_toolpath:/home/owner/share/tmp/sdk_tools/?\s*$')) {
                throw 'The TV did not advertise the tested SDK upload path. No update attempted.'
            }
            $appId = "$packageId.AmbientOS"
            $apps = @(Invoke-BaselineTool $sdb @('-s',$Target,'shell','0','vd_applist'))
            if (!($apps -match "app_id\s*=\s*$([regex]::Escape($appId))(-+|\s*)$")) {
                throw 'No matching installed AmbientOS widget found. Check TV_TARGET.'
            }
            $path = '/home/owner/share/tmp/sdk_tools/AmbientOS.wgt'
            Invoke-BaselineTool $sdb @('-s',$Target,'push',$signed,$path)
            $result = @(Invoke-BaselineTool $sdb @('-s',$Target,'shell','0','vd_appinstall',$appId,$path))
            $result | Write-Output
            if (!($result -match 'install completed')) { throw 'TV did not confirm installation.' }
        } else {
            Invoke-BaselineTool $tz @('install','-e',$Target,'-p',$signed)
        }
    }
    launch { Invoke-BaselineTool $tz @('run','-e',$Target,'-p',$packageId) }
    debug { Invoke-BaselineTool $sdb @('-s',$Target,'dlog') }
    uninstall { Invoke-BaselineTool $sdb @('-s',$Target,'uninstall',$packageId) }
}
