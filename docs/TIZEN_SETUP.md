# Install AmbientOS on a Samsung TV

AmbientOS is a Tizen Web app targeting Samsung TV 8.0 or later. Keep the existing HTML, CSS, JavaScript and config.xml. Version 1.0.0 was signed, installed and launched on a Samsung UA43F5600FUXXL running Tizen 8.0.

## 1. Set up VS Code on Windows

1. Open this repository in VS Code. In Extensions (Ctrl+Shift+X), look up `@id:tizen.vscode-tizen-csharp` and enable or install the [Tizen Extension](https://marketplace.visualstudio.com/items?itemName=tizen.vscode-tizen-csharp). It supports Web apps. You can skip creating a .NET project.
2. Open the Tizen icon in the Activity Bar. On first launch choose a writable SDK directory outside this repository and let the extension install the shared Baseline SDK. Keep the selected folder path. If the prompt is missing, open Ctrl+Shift+P and choose **Tizen: Set SDK Path**. If you already have a Baseline SDK, choose its existing root. See the [extension setup](https://samsungtizenos.com/docs/sdk-tools/dotnet/vscode/vscode-ext/Tizen/dotnet.md).
3. Follow [Samsung's TV extension setup](https://developer.samsung.com/smarttv/develop/tools/additional-tools/vscode-extension-new.html) for the **Tizen TV** add-on from Samsung. In the Tizen panel open **Packages → Advanced**, or run **Tizen: Package Manager**. Check that the latest compatible TV extension and the Samsung Certificate Extension are installed. Skip Flutter-specific steps.
4. Open a new PowerShell terminal at the repository root. The helper detects the VS Code extension's bundled SDK even when PowerShell cannot find a bare `sdb` command.

~~~powershell
.\scripts\tizen.ps1 doctor
~~~

Expect paths ending in `tools\tizen-core\tz.exe` and `tools\sdb.exe`. The helper checks an explicit `TIZEN_SDK` first, then `$env:USERPROFILE\.tizen-extension-platform\server\sdktools\data`, then PATH if the bundled SDK is absent. If a previous example set a nonexistent path, clear it in this terminal with `$env:TIZEN_SDK = $null`. For a custom SDK, set `$env:TIZEN_SDK` to the actual folder containing tools. Repeat the check. It only locates executables and does not contact the TV or read certificates.

To use bare `sdb` commands in the same PowerShell session, you can add the folder containing the detected sdb.exe to the session PATH. This example assumes the bundled SDK. The project helper works without this step.

~~~powershell
$tools = "$env:USERPROFILE\.tizen-extension-platform\server\sdktools\data\tools"
if (Test-Path "$tools\sdb.exe") { $env:Path = "$tools;$env:Path" }
sdb version
~~~

## 2. Connect the TV

1. Check **Settings → Support → About This TV** and note the model and software version. Keep your DUID and serial number private.
2. Put your computer and TV on the same trusted network. Run `ipconfig` in PowerShell and note the **PC's IPv4** on the active Wi-Fi or Ethernet adapter. Find the **TV's IPv4** separately in the TV's network status.
3. On the TV, open **Apps → App Settings**, then enter **12345** with the remote or on-screen keypad. Enable Developer Mode, enter the **PC's IPv4**, confirm and reboot the TV. Check the Apps screen for Develop Mode. See [Samsung's Developer Mode instructions, step 1](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html).
4. In VS Code choose **Tizen: Remote Devices** or **Connect Device** in the Tizen panel. Use **Create Custom Connection**, a name, the **TV's IPv4** and the TV port (normally 26101). Add it and choose **Connect**. See [Samsung's VS Code connection guide](https://developer.samsung.com/smarttv/develop/tools/additional-tools/vscode/connecting-to-tv-device.html). Keep this port on your LAN.
5. In the same terminal, replace the sample address. The helper connects via SDB and checks the device list for that specific TV. If VS Code has connected already, an already-connected message is fine. You can also run this command directly after step 3.

~~~powershell
$env:TV_IP = '192.168.1.50'
.\scripts\tizen.ps1 connect
~~~

Copy the exact serial from the row marked **device**. A typical serial looks like this.

~~~powershell
$env:TV_TARGET = '192.168.1.50:26101'
~~~

If it shows offline or unauthorized, check Developer Mode, the PC address and the reboot. Guest Wi-Fi or client isolation may prevent connections.

If the TV is reachable but refuses SDB, check that the Developer Mode host IP is still the PC's IPv4. With the TV on, hold the remote's power button until it turns off and back on. Confirm Develop Mode in Apps and recheck the TV address. For a TV with Instant On, Samsung recommends a full power cycle. See [cold boot instructions](https://www.samsung.com/us/support/troubleshoot/TSG10002361/) and the [Samsung developer FAQ](https://developer.samsung.com/faq?ct=CT011000).

## 3. Create a Samsung signing profile

1. With the TV connected, run **Tizen: Create Certificate**. Enter a profile name such as `AmbientOS` and choose **Create Samsung Certificate**. Choose TV if prompted.
2. Enter the author details and keep a secure backup of your author certificate and password outside this repository. Select the public distributor privilege level and compatible version. Under **Distributor Details → Add individual DUIDs**, check the DUID of the connected physical TV. If it is absent, reconnect the TV and use **Refresh DUID List**. On the tested set, the extension prepended a permission warning to the ID. Confirm the separate identifier line with the SDK's `sdb -s $env:TV_TARGET shell 0 getduid` and enter only that ID manually. Keep it private.
3. Choose **Create**, sign in to Samsung Developers and confirm that the profile appears. Follow [Samsung's certificate guide](https://developer.samsung.com/smarttv/develop/tools/additional-tools/vscode/creating-certificates.html). Use **Permit to install applications** if offered for the connected device. Keep keys and certificates private.

## 4. Package, install and launch

Use the same PowerShell terminal. For a fresh checkout run `npm ci` first. Complete [Cloud deployment](DEPLOYMENT.md) once. Set the existing HTTPS origin without a trailing slash or path and use the exact profile name. These commands do not deploy the Worker.

~~~powershell
$env:AMBIENT_ORIGIN = 'https://ambientos.YOUR-SUBDOMAIN.workers.dev'
$env:TIZEN_PROFILE = 'AmbientOS'
npm run package:tv
~~~

Check for success before continuing. The build stages the TV files in `apps/tv/dist`, checks `dist/AmbientOS-unsigned.wgt`, then uses [Tizen-Core](https://github.com/Samsung/tizen-docs/blob/master/docs/sdk-tools/baseline-sdk/tizen-core/tizen-core-cli.md) to sign a separate `dist/AmbientOS.wgt`. The helper checks for both signature files. The TV verifies their validity. If the profile cannot be found, set `$env:TIZEN_PROFILES_PATH` to the full path of the SDK's existing profiles.xml and repeat packaging. Back up any signed releases you want to keep before repackaging.

~~~powershell
.\scripts\tizen.ps1 install
.\scripts\tizen.ps1 launch
~~~

You can also open **AmbientOS** from Apps on the TV. If the TV rejects installation, check the Samsung distributor certificate, the selected DUID and the firmware. Rebuild with the correct profile. The unsigned widget is only for inspection.

## 5. Pair and display photos

1. Scan the QR code or enter the eight digits in **AmbientOS Studio → Pair TV** at your hosted address. Sign in, name the display and approve pairing. Keep the admin key on the phone or PC.
2. In **Photos → Sources**, confirm your synced folder or connect one. Select the album on **Home**. If the TV points at the wrong server, **Down → Backend URL** changes it and clears local pairing. Revoke the old device at its previous server.
3. Left and Right change images. Enter pauses or resumes. Up opens details. Down opens quick settings. Back dismisses an overlay or exits.
4. Turn off the PC and test playback, standby and a cold reboot. Keep Developer Mode enabled while testing. Installation persistence and whether this firmware requires Developer Mode after installation remain unverified. Record the [hardware checks](TV_COMPATIBILITY.md).

## Maintenance

- For an update, increment the widget version in `apps/tv/config.xml`, keep the same author certificate, set AMBIENT_ORIGIN, run `npm run package:tv`, then `.\scripts\tizen.ps1 update` and `.\scripts\tizen.ps1 launch`. Keep the install filename `AmbientOS.wgt`. Versioned filenames can produce the wrong ID and Tizen-Core can attempt an uninstall before installation. The update helper uses the Samsung TV installer through Baseline SDB, verifies the target app and keeps local pairing. Use a trusted private network because SDB can transfer the signed package unencrypted.
- For diagnostics use **Down → Diagnostics**, **Tizen: Show Device Log** or `.\scripts\tizen.ps1 debug` where [SDB](https://github.com/Samsung/tizen-docs/blob/master/docs/sdk-tools/baseline-sdk/common-tools/smart-development-bridge.md) permits logs. Press Ctrl+C to stop streaming. Keep device logs private.
- To remove the app and its local data, use the TV Apps panel or `.\scripts\tizen.ps1 uninstall` on a device supporting SDB removal. Revoke the paired device in AmbientOS Studio.
