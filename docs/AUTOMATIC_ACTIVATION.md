# Activation and safety

## Active SmartThings automation

On December 18 the owner enabled **AmbientOS - 5 minutes on Home** in the SmartThings cloud. The rule runs independently of the laptop, the phone and the Cloudflare trial token. The old observation Worker is paused. The main AmbientOS Worker still supplies the photos and settings. No changes to the TV package are required.

The [rule generator](../scripts/smartthings-home.ts) targets a single TV. While SmartThings reports power on, Samsung requests a refresh once per minute. The timer starts when Samsung reports the TV on and Home visible. After 300 seconds it checks power and Home again and requests a refresh. It waits 15 seconds, checks the TV state, requests another refresh, waits 10 seconds, then checks again before asking Samsung to launch AmbientOS. With normal reporting the wait is about 5 minutes 25 seconds to 6 minutes 25 seconds from pressing Home. Network delays can extend it.

The rule counts time browsing Home. It has no access to remote inactivity. A reported change away from Home cancels the condition. Samsung can keep a stale Home label or show Home over other content. Even two refreshes cannot eliminate interruptions. The owner accepted this risk for the native rule. The rule contains no power, input or volume commands. A new visit to Home can start a new timer, including after exiting AmbientOS.

To pause it, look for **AmbientOS - 5 minutes on Home** under SmartThings → Routines and turn it off if listed. If the app does not show API-created rules, use the official SmartThings CLI with the same Samsung account. Run `smartthings rules` to find the rule, then inspect it with `smartthings rules <rule-id> -l <location-id>`. To permanently remove only that automation, verify its name and target TV before running `smartthings rules:delete <rule-id> -l <location-id>`. Removing the rule leaves manual launch available. Changing Studio or the Cloudflare trial does not disable the Samsung rule.

### Automatic launch verified on December 18

The TV reported AmbientOS stopped before the test. After the owner switched from Netflix to Home, Samsung recorded Home at 15:11:04.687 IST. The TV still reported AmbientOS stopped at 15:16:28.834. It was running and visible at 15:16:35.873. Samsung recorded the AmbientOS label at 15:17:04.947, clearing the Home condition. The laptop made only status reads during the countdown. The previous Cloudflare trial was paused. Exactly one enabled cloud rule was verified before signing out of the temporary CLI profile.

Both final checks require power on, the Home label, the tested dtv input and an empty channel number. They exclude reported playing, paused, buffering, fast forwarding and rewinding states. Samsung's rule readback omitted the empty string inside the channel comparison. The Home case worked on this TV, but the channel guard has not been independently verified with live TV under Home. The earlier Netflix tests were observation-only.

## Five-minute Home trial (paused)

The optional Worker in `apps/home` tests time on Home, including time spent navigating menus. It is independent of the simulator's one-minute system idle test. The default deployment is **observe**. It never sends a launch in that mode. This trial has no bindings to the AmbientOS photo library, Studio sessions or Google credentials.

The Worker uses one SQLite-backed Durable Object and an alarm approximately once per minute. Each check reads power, requests a refresh if on, waits 12 seconds and reads the status again. It counts only a newly timestamped `com.samsung.tv.csfs` label with an empty TV channel, the tested dtv input, and no conflicting playback or input report. Other apps, channels, HDMI, missing evidence, old timestamps and request errors cancel the count. Gaps over 85 seconds restart it. The first qualifying sample starts the clock. At least 300 seconds must pass before a later qualifying reading can complete it. A short app visit between polls can be missed. This is not a guarantee of continuous inactivity or detection of media under an overlay.

The test keeps counters, times and coarse result codes. It stores no channel names or viewing history. The launch action is disabled by default and requires a separate deliberate deployment after verification. It uses the tested launch ID and the normal Samsung app transition. It cannot replace the built-in screen saver. The alarm stops on authorization failure, uncertain launch or after 24 hours. [Samsung personal tokens](https://developer.smartthings.com/docs/getting-started/authorization-and-permissions) expire 24 hours after issue. [New API Access apps](https://developer.smartthings.com/docs/service-integrations/app-setup) require a paid developer or business plan.

The deployed test uses only Worker secrets for the selected TV ID, a random status key and a temporary SmartThings token. Enter the token privately with `npx wrangler secret put SMARTTHINGS_PAT --config apps/home/wrangler.jsonc`. Never pass a token on a command line. The private operator can POST `/start` once in observation mode and GET `/status` with the status key as a bearer credential. GET `/health` shows only the configured mode and duration. Revoke the temporary token via [SmartThings](https://account.smartthings.com/tokens) to end access early. Use `npx wrangler secret delete SMARTTHINGS_PAT --config apps/home/wrangler.jsonc` to remove the expired token from the trial Worker. These commands do not target the main Worker.

### Physical results, 18 December 2026

In SmartThings Advanced, the label remained on Home while Netflix was already playing. An explicit refresh returned `org.tizen.netflix-app`. A live broadcast later reported a channel name and number. The subsequent Home overlay check returned Netflix, so Home with a live broadcast underneath remains inconclusive. YouTube, Prime Video and HDMI were not tested on the set.

Cloudflare observed one fresh Home reading followed by eight stale readings. The observation-only comparison timer reached 300 seconds by counting unchanged Home labels. The protected clock held at zero and the final response had no newly timestamped fields. There is no reliable basis for enabling automatic launch from these readings. The owner chose to keep blocking stale results. No launch was sent by the trial.

### Native SmartThings Rules test, 18 December 2026

With the Cloudflare trial paused, the owner switched from a streaming app to Home. A temporary [SmartThings Rule](https://developer.smartthings.com/docs/automations/rules) ran in Samsung's cloud. It checked for the Home label remaining for 300 seconds with the TV on. Its only device command was a status refresh. The test used the SmartThings CLI for setup and status reads. Samsung scheduled the actions independently of the laptop and the trial's personal token.

The event-only rule still saw the previous app more than five minutes after the owner confirmed Home at 10:48 IST. Adding a scheduled refresh every minute while the TV was on produced the correct Home label at 10:54. Repeated checks then returned the same timestamp. The public device history showed no matching screen events. It cannot establish whether a delayed action executed.

At 11:00:10, the Home timestamp was still 10:54. The temporary rule was removed and its absence verified. Confirmation that the streaming app was visible arrived after removal, so cancellation by the native rule remains unverified. SmartThings still reported Home at 11:01:33 and 11:02:14. With Cloudflare back in observation mode, its 11:02:19 refresh produced a different label timestamped 11:02:21. The protected timer stayed at zero. The temporary CLI profile was signed out.

An unchanged value can mean either that the screen is unchanged or that the latest report is missing. The [Rules SDK](https://github.com/SmartThingsCommunity/smartthings-core-sdk/blob/main/src/endpoint/rules.ts) exposes the device attribute value and trigger settings. No reliable way to require a newly reported Home value on this TV was found. Keep launch disabled on stale data. The separate manual launch test does not verify an automatic launch.

### Netflix switch near the five-minute cutoff, 18 December 2026

The Cloudflare trial was paused throughout. Samsung confirmed a temporary cloud rule with one refresh per minute while on and two refreshes 15 seconds apart if Home remained for 300 seconds with power on. The second refresh also required power on. There was no launch command. The laptop only sampled the reported status during the timed run.

| Elapsed from Samsung's Home timestamp | Observation |
|---|---|
| 0 s | Home stamped 14:41:05.245 IST |
| About 290 s | Owner reported pressing Netflix at 14:45:55. The remote press was not independently timed. |
| 298.644 s | Last sampled Home response, still carrying the original timestamp |
| 299.540 s | Samsung timestamp for Netflix, 14:46:04.785 IST |
| 303.075 s | First sampled Netflix response |
| 317.027 s through 334.062 s | Netflix still reported |

The observed values at both post-deadline checks would block a launch. The Netflix timestamp predates the threshold by 460 ms. This does not establish what the rule saw at exactly 300 seconds or prove the delayed branch executed. The ordinary minute refresh could have detected Netflix first. A future test of the second refresh specifically would need Home to remain reported through the first check and an app switch before the second. Keep stale readings blocked.

Verified removal of the temporary rule, signed out the test CLI profile and restored the separate Cloudflare trial to observation. Neither the TV app nor the main Worker changed.

### Netflix switch between refreshes, 18 December 2026

The temporary cloud rule used the same refresh-only configuration as the 290-second test. Cloudflare polling was paused, and the laptop read status without issuing refreshes. Samsung first recorded Netflix at 14:52:00.661 IST, then Home at 14:53:00.664. Elapsed time starts at that Home timestamp.

| Elapsed | Observation |
|---|---|
| 301.4 and 304.0 s | SmartThings still reported Home after the first refresh was due. |
| About 305 s | The owner reported pressing Netflix at 14:58:06 IST. |
| 309.0 and 313.3 s | The cached Home label persisted. |
| 315.319 s | Samsung timestamped Netflix at 14:58:15.983, 319 ms after the second refresh was due. |
| 316.3 to 374.1 s | Every sampled response showed Netflix with that timestamp, including after the next regular minute check. |

The timing strongly suggests the second refresh detected the switch. There was no command execution trace to prove the cause. The sample at 316.3 seconds would block launch. Reading immediately at 315 seconds might still have returned Home. Any future experiment should wait for a fresh response before deciding and cancel on stale or missing status. A fixed delay by itself cannot guarantee a fresh reading. No launch action was installed.

## Normal operation

Launch AmbientOS from Apps and pin it to Home if the TV offers that action. Studio commands and schedules are for the visible display. Visibility loss suspends polling and playback. Resume starts a refresh. A stale heartbeat becomes offline. A last report is never proof of TV power. Studio cannot wake the TV, change its input or launch a closed app.

[Samsung's screensaver API](https://developer.samsung.com/smarttv/develop/guides/fundamentals/setting-screensaver.html) toggles the built-in saver. Suppression is off initially. Themes → Schedule & power enables it during connected playback. Pause, hidden state, night clock and exit request restoration. A crash or forced termination can prevent cleanup. Keep system protections enabled. Night hours wrap midnight. Maximum session switches to a paused dim clock and does not turn off the LCD backlight.

## Evidence required for automatic launch

The requested condition is **60 continuous seconds idle at Home with no app running**. The local detector in apps/tv/src/platform.ts requires positive system evidence of idle, power on, Home visible, no running app and no playback. A paused stream, live TV, HDMI, standby or missing status cancels the countdown. Confidence below 99%, duplicate readings and data older than 15 seconds are discarded. A gap longer than 15 seconds restarts the minute. Manual override blocks confirmation for five minutes. Logs retain ten transitions.

This check runs only on supplied observations. The browser simulator's **Simulate idle Home screen** action supplies one synthetic reading per press. The installed widget has no verified system idle event source. The separate SmartThings rule measures reported time on Home. Confirmation in the simulator never starts an app. Inactivity within AmbientOS, a hidden app, an empty device report or no remote input cannot establish system idle.

## SmartThings with the phone away

The owner confirmed this Samsung UA43F5600FUXXL appears in SmartThings. [SmartThings Rules](https://developer.smartthings.com/docs/automations/rules) can execute in the cloud or on a compatible hub. A TV-only condition and action can therefore run without the setup phone at home. Avoid phone presence, phone shortcuts or a timer based only on TV power. Being able to open an app from the interactive remote does not establish that it is available to a routine.

Check the following in a draft routine without saving it. Menu names vary by app version.

1. Under **Routines → + → Then → Control devices**, select the TV. Look for an app launch action and check whether **AmbientOS** is selectable. A list limited to store apps will not help. A command to open Samsung Ambient Mode would open Samsung's own feature.
2. Under **If → Device status**, select the TV. Look for explicit system idle, an inactive app state and the ability to require that combination continuously for one minute. Home alone could be an overlay on a playing stream. An unrelated timer or a delayed action that ignores renewed activity would interrupt viewing.
3. For a deeper check, use the signed-in [SmartThings Advanced web app](https://my.smartthings.com/advanced) under Devices, or inspect the [device description and status](https://developer.smartthings.com/docs/getting-started/quickstart) with authorized read access. [Capabilities](https://developer.smartthings.com/docs/devices/capabilities/) define the attributes and commands on each component. Record only the relevant capability names, supported commands and state labels. Keep account credentials, tokens, identifiers and full device reports private. The routine editor may expose fewer options than the API.
4. Before enabling any automation, validate the candidate condition across Home, streaming, paused video, live TV, HDMI playback, disconnected HDMI and standby. It must clear as soon as activity resumes, even near the end of a delay. For any future controller, cancel on missing or stale state, source changes, power off or manual exit. Require a fresh positive state before a single launch. Never wake the TV.

## What was verified on this TV

On 17 December 2026, with Developer Mode enabled, the TV reported power on. Its [local application status interface](https://github.com/xchwarze/samsung-tv-ws-api/blob/master/samsungtvws/rest.py) returned the following while AmbientOS was open. Only read requests were made.

| Identifier | Status result |
|---|---|
| `AmbientOS1.AmbientOS` | Running and visible |
| `AmbientOS1.Display` | Running, visibility false |
| `AmbientOS1` | HTTP 404 on the local status route. This remains the package ID used with the Baseline SDK. |

These responses show why running alone is unreliable. The TV's advertised local metadata provided no general idle signal.

## SmartThings test on 17 December 2026

Checked the actual VD-STV-2024 device profile in [SmartThings Advanced](https://my.smartthings.com/advanced). It listed 147 attributes and 59 commands. The TV was online with cloud execution.

**Manual launch from Home worked.** With the owner's permission, after more than one minute on Home, a single `custom.launchapp` → `launchApp` command used `AmbientOS1.AmbientOS` as appId and `AmbientOS` as appName. The TV's local status changed from running and hidden to running and visible. This confirms foregrounding on an awake TV. Cold start after process termination and launch from standby were not tested.

**Idle detection failed.** The `samsungvd.thingStatus.status` value stayed at Idle with an 8:01 PM timestamp before, during and after the Home test. Its separate updatedTime row was stamped 8:13 PM. A full page reload after the successful launch showed the same values. The playbackStatus and content fields were empty. The input label was dtv and the event list showed only power changes. The selectedAppId attribute belongs to light control and was empty. None reliably established that the user was idle with no app or media active. No recurring rule was created. Do not treat unchanged status or a blank playback field as proof that it is safe to launch.

## SmartThings retest on 18 December 2026

The owner confirmed Home with no playback. The TV reported AmbientOS stopped and hidden. After more than 60 seconds on Home, one owner-approved SmartThings `custom.launchapp.launchApp` command at 08:17 IST started `AmbientOS1.AmbientOS`. The TV then reported it running and visible. This verifies a cold app launch on an awake TV. The timer was manual. No routine was created.

The standard SmartThings `refresh.refresh` command updated `tvChannel.tvChannelName`. It read `com.samsung.tv.csfs` on the first Home screen at 08:15 and `AmbientOS1.Display` after launch at 08:17. The label for the running app differs from its launch ID. The Idle reading stayed at 20:01 on 17 December across both refreshes. The event list showed only power changes.

After the owner pressed Home, the TV reported AmbientOS running and hidden. The SmartThings page continued to show `AmbientOS1.Display` for more than a minute. An explicit device refresh at 08:20 returned `com.samsung.tv.csfs` again. That label appeared both with AmbientOS stopped and with it running in the background. It cannot establish that all apps have stopped. A refresh timestamp records the report time and gives no measure of how long the remote has been idle.

At 08:21 the owner moved the selection on Home. SmartThings acknowledged another refresh. The channel label still showed the 08:20 value and Idle retained the previous evening's timestamp, including after reloading the page. No navigation event appeared. A one-minute rule based on an unchanged label would risk opening AmbientOS while someone was browsing.

Two passive checks of Samsung's local remote WebSocket produced connection confirmations and protocol heartbeats. Neither produced a one-minute idle event. The owner stopped the longer test before any confirmed screen saver transition, so a screen saver event remains unverified.

## Other options

- [Samsung multitasking](https://developer.samsung.com/smarttv/develop/guides/fundamentals/multitasking.html) pauses the Web app's JavaScript when another app or channel takes over. The [screensaver API](https://developer.samsung.com/smarttv/develop/guides/fundamentals/setting-screensaver.html) exposes control over the built-in saver. No supported registration mechanism for a replacement idle app was found.
- For power-on only, check **Settings → General → Smart Features → Autorun Last App** if available. [Samsung India](https://www.samsung.com/in/support/tv-audio-video/how-to-activate-or-deactivate-the-smart-hub/) documents this setting. Test with AmbientOS as the last app. Support for this sideloaded app on the exact firmware is unverified. It will not switch away from a paused film.
- [Home Assistant](https://www.home-assistant.io/integrations/samsungtv/) supports source controls with model-dependent application lists. A local controller would require an awake host and verified launch support plus an independent idle signal. No reason to buy hardware on the present evidence. The Cloudflare Worker has no route to the private TV address. Keep control ports off the internet.
