# Vynk · Messaging and WebRTC calls

[Open the web app](https://vynk.abhinas-apps.workers.dev/) · [Cloud setup](cloud/README.md) · [Performance report](PERFORMANCE.md) · [Android release](https://github.com/Abhinaskhadanga/Vynk/releases/tag/cloud-5.20.5)

Vynk is an Android and web communication prototype with messaging, voice and video calls, screen sharing and encrypted backups. The Android client and web app share a Cloudflare Worker. Use test accounts and fictional conversations when exploring this unaudited prototype.

## Architecture

```mermaid
flowchart TD
    a["Android client"] --> api["Cloudflare Worker"]
    b["Web client"] --> api
    api --> db["D1 · messages and sessions"]
    api --> kv["Workers KV · uploaded media"]
    api --> assets["Web assets and Android release"]
    a <-->|"WebRTC media"| b
```

The diagram shows a direct call. Signaling passes through the application server. WebRTC can also use a TURN relay when a direct connection is unavailable. A separate HTTPS compatibility mode supports fallback calling. Network conditions and device behavior affect which path works.

| Code to inspect | Responsibility |
| --- | --- |
| [Web client](cloud/Vynk-Cloudflare/local/public/) | Chat interface and browser interactions. |
| [Worker routes](cloud/Vynk-Cloudflare/worker/index.js) | `GET /api/state` refreshes conversation state. `POST /api/message` sends a message. `POST /api/signal` exchanges call signaling. |
| [Media adapter](cloud/Vynk-Cloudflare/worker/media.js) | Stores uploads separately from relational records. |
| [Android client](cloud/android-work/) | Packages the mobile client and its release checks. |
| [Cloud deployment guide](cloud/Vynk-Cloudflare/README.md) | Explains the Worker, D1, KV and static asset bindings. |

## What changed in the browser benchmarks?

The [5.20.0 performance study](PERFORMANCE.md) used local Chromium sessions with synthetic media and simulated network profiles. Times below are medians in milliseconds. Each cell compares 5.19.0 with 5.20.0.

| Profile | Cold page load | Open a chat | Reopen a chat |
| --- | ---: | ---: | ---: |
| Wi-Fi | 1,699 → 954 | 146 → 63 | 102.5 → 29 |
| Mobile | 949.5 → 1,623 | 286 → 123 | 218 → 23 |

Chat navigation was faster in both profiles. Cold navigation on the simulated mobile network was slower. The cold-start measurements used two trials per version and profile, while each chat measure used six. Physical Android devices and real carrier networks still need separate testing.

## Run the Cloud checks

Use Node.js 22.13 or later. From the repository root, run the following commands.

```bash
cd cloud/Vynk-Cloudflare
npm ci
npm test
npm run preview
```

The test runner builds the web bundle and executes its checks. The preview command runs a Wrangler dry run. It does not publish a release. Follow the [Cloud guide](cloud/README.md) for deployment and Android updates. Keep signing material and credentials outside Git.

## Release history and installation notes

Vynk Cloud and the original Android application have different package identities. Check the edition before following an upgrade procedure.

<details>
<summary>Cloud 5.20.5, original 5.20.0 and earlier release notes</summary>

## Vynk Cloud 5.20.5

[Cloud source and deployment guide](cloud/README.md) · [Android Cloud release](https://github.com/Abhinaskhadanga/Vynk/releases/tag/cloud-5.20.5)

The Cloud app uses its own Android package. The original project follows below.

## Vynk 5.20.0

[Android APK](https://github.com/Abhinaskhadanga/Vynk/releases/download/v5.20.0/Vynk-5.20.0.apk) · [Project ZIP](https://github.com/Abhinaskhadanga/Vynk/releases/download/v5.20.0/Vynk-5.20.0.zip) · [Release notes and checksums](https://github.com/Abhinaskhadanga/Vynk/releases/tag/v5.20.0) · [Benchmarks](PERFORMANCE.md)

See [RELEASING.md](RELEASING.md) for the GitHub build workflow, signing and required release assets.

## Android upgrade

Install the signed APK over 5.19.0 Stable. Keep the encrypted backup and leave app data in place. The Android package, signing certificate, web origin, device identities, wallpaper database and backup format stay the same.

### Local launch

After online synchronization, the app stores a read-only encrypted preview in a separate IndexedDB database. It can include up to 40 non-archived chats, 16 small avatars and 18 recent ordinary text messages in each of the last 12 active conversations. It skips expiring and view-once content, file keys, live-location cards and attachments. Existing local wallpaper settings are applied separately. A first sign-in, an account change, cleared storage, a locked app or an unavailable cache can require a fresh sync.

The preview is bound to a session-specific tag and device. The session cookie stays HttpOnly. Preview data uses a non-exportable local AES-GCM key. The preview expires within six hours or at the session deadline, whichever comes first. Signing out invalidates the preview. As with other offline clients, messages removed remotely and remote session changes may be reflected only after reconnection. Sign out before sharing the device and enable App Lock for privacy. Preview access alone cannot send messages or mark them read.

Long conversations start with up to 36 messages. Choose Load earlier messages for older pages. Search covers the loaded history. Media near the viewport loads on demand. The QR generator loads only for recovery by QR code.

### Calls and refresh rate

On supported hardware the app asks for 720p at 60 fps. Data Saver requests 30 fps. The browser negotiates codecs and hardware support. The peer-to-peer path uses video elements, a motion hint, an audio priority and a controller that adapts bitrate and resolution to link conditions. A shared screen temporarily takes the outgoing video slot. Stopping sharing restores the camera. On Android, system screen capture still needs permission. The encrypted HTTPS fallback may have much lower frame rates and higher delay. It does not offer a guaranteed 30 or 60 fps.

Open Settings → Call connection → Check animation speed to measure three seconds of animation callbacks. Incoming video speed appears during a call. Android may limit refresh rate when power saving is active, the display is set to a lower rate or the device is hot.


## Vynk 5.19.0

This release refreshes the interface on Android and the web. Use the signed update over the Stable app. Keep an encrypted backup. No account, encryption key, wallpaper or backup format migration is required. The system font is used locally. Reduce motion and reduced transparency are supported where the browser exposes these preferences.


Large titles, grouped controls and translucent bars adapt to light, dark and AMOLED mode. Swipe down from a sheet header to close it. Tap the resize icon on a received screen share to enlarge it, then tap it again to restore the call view.

## Checking the interface

After building the site, use Node with Playwright and Chromium to run `node scripts/check-glass.cjs`. Set `CHROMIUM_PATH` to your browser executable if needed. This creates temporary test data, inspects widths from 320 to 1280 pixels and measures animation frame intervals during tab switches. Hardware, compositor and display refresh rates affect the measurements.

For a manual upgrade check, create an encrypted backup on 5.18.3 Stable. Install the signed 5.19.0 APK over it without clearing data. Check the account, open an older encrypted message and compare the chat wallpaper and bubble colours. During a call, test the screen resize control in both portrait and landscape, then stop sharing and check that the microphone still works.

## Vynk 5.18.4

Install over 5.18.3. Two updated HTTPS peers use 180 ms media intervals and smaller image budgets. Under the call timer, “Screen round trip” is a smoothed time from preparing a shared image for transmission until a receipt comes back after the other app loads it. It includes both network directions and scheduling, and excludes initial screen capture. No device clock sync is needed. This does not measure speech delay.

For a physical check use two accounts and separate Wi-Fi and mobile data connections. Share a running clock in each direction for at least 30 seconds during voice and video calls. Record the route, round trip where available, audible dropouts and whether the clock freezes. Stop from the notification and verify capture ends. Do not send screenshots of private content.


## Vynk 5.18.3

Update both phones in place. On encrypted HTTPS calls between updated clients, the sender sees “Screen received” after the receiving app loads an image. “Waiting for confirmation” indicates missing or delayed receipts. A receipt cannot establish whether someone looked at the screen. The Android HTTPS path skips the video conversion for screen images and resizes large frames separately from audio transmission.


## Vynk 5.18.2

Install over 5.18.1 on both phones. This release handles Android screen buffers with partial final-row padding and clears stalled HTTPS screen images. Test using separate accounts on Wi-Fi and mobile data. In each call type, cancel once, then share a scrolling screen in both directions, rotate the sender, stop from Android and hang up during another share. Verify audio, camera restoration and disappearance of the sharing notification. The automated projection test uses simulated frames.


## Vynk 5.18.1

Install over 5.18.0. Both participants should update for shorter HTTPS video intervals. The microphone now uses 20 ms blocks and keeps sending if a shared screen frame fails. After network stalls the app skips stale packets to catch up, so brief gaps can occur. For a two-phone check, use separate accounts on Wi-Fi and mobile data. During each voice and video call share a clock in each direction, speak while scrolling, stop sharing, verify the microphone and camera state, then end a call while sharing. Check that the capture notification disappears.


## Vynk 5.18.0

Use the signed APK to update 5.17.0 in place. Keep an encrypted backup. Your self-chat uses your profile photo in the list, header and chat theme picker.

During a connected one-to-one voice or video call, both people need 5.18.0 or the current website. Choose **Share screen**, approve a screen or window, and use **Stop sharing** to return to the previous call. Use an app window when available and hide private notifications. Desktop browsers need display capture support. Android uses the system picker and provides a stop notification. Your microphone setting is preserved. Device audio and group screen sharing are not included.

Automatic routing tries WebRTC first for users without a saved route. A direct connection can expose network addresses to the other participant. Choose encrypted HTTPS in Call connection to avoid a direct route. HTTPS screen updates are lower frame rate. No specific delay or frame rate is guaranteed.


## Vynk 5.17.0

The Android app supports Firebase Cloud Messaging. Install the signed update over 5.16.2 and enable Alerts. In the toolbar, open **Message alert check**. Only **Firebase verified** means the account received the Firebase challenge. If it says **Polling fallback**, message polling remains active. Use **Retry push** after configuration. Incoming calls still use the listener.

A push contains a wake signal, never the sender, message text or chat ID. The receiver retrieves current unread eligibility over the existing signed-in session. Delivery requires working Google Play services, notification permission and connectivity. Reopen Vynk after force-stop. For a physical test use different accounts on Wi-Fi and mobile data, check lock and swipe-away separately, verify the alert and its Firebase record, then swap phones. See FIREBASE.md for deployment.


## Vynk 5.16.2

Install over 5.16.1 and keep your backup. Enable Alerts and allow Android notifications. Vynk checks immediately when leaving the app, swiping away the task or reconnecting. For two minutes it targets a check about once per second, then returns to the normal five-second interval. This can consume extra battery and data. It uses the ongoing listener and scheduled backup checks. Android deep sleep, battery limits and connectivity can delay alerts. Reopen Vynk after force-stop.

### Two-phone check

1. Use two different accounts and an unmuted chat. Connect the phones to different networks. On the receiver, open **⋮ → Message alert check → Clear results**.
2. Leave the conversation open and lock the receiver. Send one message from the other phone. Check the actual sound and notification before unlocking.
3. Swipe Vynk away from Recent apps on the receiver. Lock it, then send a second message. Repeat after more than two minutes to check normal polling.
4. Open **⋮ → Message alert check**. The two recent records estimate milliseconds from server receipt to Android's notification request. They include lock state and whether Android reported task removal. They cannot confirm display, vibration or sound.
5. Swap the phones and repeat. Record missing alerts and timings without private chats.


## Vynk 5.16.1

Install over 5.16.0. Keep your backup. Turn on Alerts and allow Android notifications. The ongoing listener checks for messages while Vynk is in the background. If it stops, Android can run a separate network check on a flexible 15-minute schedule. Sleep, battery restrictions and network outages may delay either path. After a force-stop, reopen Vynk.

Disabling Incoming calls no longer stops message checks. The latest unread alert can remain for up to 24 hours or the remaining message lifetime, whichever is shorter. Message text stays private. The listener suppresses duplicate alerts and ignores muted or archived chats.

### Two-phone delivery check

Use different accounts, one on Wi-Fi and the other on mobile data. Keep both signed in. Open **Android toolbar → Message alert check** on the receiver and note the previous alert time.

1. Lock the receiver and send a new message from the other phone. Record the delivery time and whether the phone sounded or vibrated.
2. Unlock and open **Message alert check**. Compare the posting time and lock status. The result reports the notification request, not what the phone displayed.
3. Swipe Vynk away from Recent apps, lock the phone and repeat with a fresh message. Check that the ongoing listener remains visible.
4. Mute the conversation and repeat. Expect no message alert. Unmute and swap the two phones.

Only share the timing, lock status and result if troubleshooting. Keep your private messages and phone identifiers off screenshots.


## Vynk 5.16.0

- Tap the camera beside the message box. **Capture & send** sends the square photo immediately to the chat named above the preview. **Capture** lets you review or retake it first.
- Choose **New chat → Message yourself** to save private notes and files. This conversation has one member and uses the regular encrypted message flow.
- Open the chat menu and choose **Disappearing messages**. The timer applies to new messages and runs from sending. Screenshots and downloaded files can survive expiry.
- In Android, enable **Alerts** and allow notifications. The existing listener checks for calls and unread messages. Use the toolbar menu to manage message sound separately. The notification hides message text. The listener can be delayed by sleep or stopped by force-stop. It checks the latest eligible unread message from the past day. Muted and archived chats are excluded.
- In browsers, use **Settings → Message notifications**. Keep a tab running. Sleeping and closed tabs may miss alerts.
- Update the existing Stable app in place. Keep a backup and avoid clearing storage or uninstalling. A physical two-phone delivery test is still required.


## Vynk 5.15.1

Open **Settings → AI device check** or choose **AI device check** on the Android sign-in screen. In a browser, use [the check link](https://vynk.prajwal-9637.chatgpt.site/#ai-check). The first run needs roughly 40 MB of model and runtime downloads. Use Wi-Fi, keep the screen on and choose Run checks. The photo check runs MI-GAN on a generated red square. The reply check uses four fixed prompts. Results stay on the screen. No camera, gallery or real chat is needed.

For two-phone verification, run on each phone separately. Record whether the screen says Android app or Browser, the version, both results and elapsed seconds. A browser run cannot verify the installed Android WebView. On failure, note the exact displayed error. Test a second run for cache reuse if space permits. Test object removal on a non-private photo and review an editable reply in a test conversation before relying on either tool. The automated checks do not measure subjective photo quality.

The editor shows progress and automatically replaces corrupted cached files. It works without persistent caching when storage is unavailable. Smart replies recognize 24-hour times, punctuated AM/PM, ambiguous times and common requests not to call. Reopen the reply menu if the selected message changes.

Update over 5.15.0 without uninstalling and keep your encrypted backups. Run npm test and scripts/check-ai.sh with CHROMIUM_PATH set. Set TEST_APK=release/Vynk-5.15.1.apk to check packaged assets in Chromium. Physical devices must be checked separately.

## Vynk 5.15.0

- **Generative erase** is under Attach → Camera & stickers. Choose a photo, open Generative erase, paint over a small object and select Generate fill. Inspect the result. Undo fill restores the previous image. Done leaves the editor and returns to preview. Tap Send photo separately. The studio uses a square crop. The model reconstructs likely pixels, so review details and edges.
- The first use fetches about 40 MB from Hugging Face and jsDelivr. Use Wi-Fi. Files are verified before use and cached where supported. Photos stay in the editor until you send them. The inference worker needs a recent WebView with WebAssembly SIMD and enough memory. Closing the editor cancels work. The APK and ZIP do not bundle the model weights.
- **Smart replies** are in the menu of a received text message. A local TF-IDF nearest-neighbour model ranks English, Hindi and Odia reply sets using the selected message. It can include meeting times in English. Low-confidence messages use quick replies. This is retrieval with editable drafts, without a cloud chatbot. Always review before sending.

Update over 5.14.0 without uninstalling. Back up first. After npm test, run CHROMIUM_PATH=/path/to/chromium bash scripts/check-ai.sh with Playwright installed. Add TEST_APK=release/Vynk-5.15.0.apk for packaged web resources. The tests use downloaded model fixtures in an isolated browser. Verify device memory, network access, WebView and native sharing separately.

The generative model is [MI-GAN](https://huggingface.co/andraniksargsyan/migan/tree/406830d0fa60666da0071c342ad2fbc8f30c5c64), © 2024 Picsart AI Research. Inference uses ONNX Runtime Web 1.22.0 from Microsoft. See MI-GAN-LICENSE.txt and ONNX-RUNTIME-LICENSE.txt.

## Vynk 5.14.0

- **Settings → Accounts** keeps two existing accounts signed in. Add the second with its username and password. Switching reloads this device and changes the active session across tabs. Only the active account receives new calls here. End live sharing and calls first. Check alerts after switching. Both accounts share device lock and global preferences. Chat keys and per-chat wallpaper are account-specific. Removing an inactive account signs it out here. Sign out ends both local sessions.
- **Attach → Camera & stickers → AI background** uses a local nearest-prototype classifier. Choose a photo and tap the subject, then the background. Add samples with Keep or Replace. Choose blur or a solid colour, check edges and use Undo or Reset. Results depend on colour separation. This editor uses the square crop and does not generate images from prompts.
- **Incoming text message → ⋮ → Smart replies** suggests editable drafts using offline English, Hindi and Odia phrases. Review before sending. No third-party model sees the chat.
- **Settings → Transfer chats** supports code-based history sync between your own devices and a password-encrypted .ccb file for readable history, supported media and settings. Use the same account and service address on both devices. Save the file on the old device, choose Share encrypted file if available, or move it by USB. On the new device choose Receive transfer file, enter the separate password, review and restore. Keep both originals until you verify the results. Clear-text content of deleted, disappearing, view-once and unavailable messages, document contents, credentials and private device keys are excluded.

Install over 5.13.0 without uninstalling. After npm test, run PLUS_TEST=1 CHROMIUM_PATH=/path/to/chromium node scripts/check-layout.cjs. Add TEST_APK=release/Vynk-5.14.0.apk for packaged web logic. Native share sheets and hardware require separate Android checks.

## Vynk 5.13.0

Type an emoji at the end of your message or use the emoji panel. Tap a suggestion to preview, edit or save a sticker. Sending replaces the trailing emoji with an encrypted sticker and keeps any preceding text in the composer. Dismiss the row with ×. Suggestions are generated locally from the emoji and this account’s saved designs.

In a conversation open ⋮ → Manage storage. Restored local files appear largest first. Filter by type and select individual files or all matching files. Review the total and confirm removal. This clears only selected restored copies from this browser or app. Keep a backup if you may need those copies. Online attachments, message text, downloaded files, wallpapers and backups are separate. The byte count includes local encryption overhead and excludes database overhead.

Update over 5.12.0 without uninstalling. Test with SMART_TEST=1 CHROMIUM_PATH=/path/to/chromium node scripts/check-layout.cjs after npm test. Add TEST_APK=release/Vynk-5.13.0.apk to run with the packaged web assets.

## Vynk 5.12.0

In a direct chat or group, choose Attach → Text stickers. Pick a colour, type up to 32 characters and tap Save or Send. Save keeps up to 24 designs in plain text on this device for the signed-in account. Saved designs are separate from backups. Sent stickers follow the existing encrypted attachment flow.

In a group, open ⋮ → My group tag. Leave the label blank to remove it. Labels are visible to group members and stored as server metadata. Anyone can choose their own label. Only the existing group owner has administrative permissions.

Use ⋮ → Create event for a one-hour invitation. Times display in the viewer’s local time. Tap the invitation to select a reminder. Import the calendar file for an embedded alert, or use Open calendar on Android and set the alert in the editor before saving. Calendar apps may ignore imported alarms. Confirm the alert and notifications in your calendar. A calendar copy shares event details outside the encrypted chat and does not follow edits or cancellations.

Install the signed update over 5.11.0. Keep your backups and use Settings → Backup & restore → Compare with backup on each phone. Do not uninstall. Browser checks use GROUP_TEST=1 CHROMIUM_PATH=/path/to/chromium node scripts/check-layout.cjs after npm test. Add TEST_APK=release/Vynk-5.12.0.apk for packaged web assets. Verify the native calendar editor and alerts on a phone.

## Vynk 5.11.0

Regular voice messages now have a seekable waveform based on the decoded recording. Tap a point, or use the arrow keys, Home and End. If decoding is unavailable, use the audio controls. While playing, go back or switch chats to keep listening in the top player. Close it with ×. Playback stops when Vynk is hidden or an incoming call takes over. Listen-once and disappearing audio do not move to the player.

In direct and group chats open Attach → Camera & stickers. Open the camera or choose a JPEG, PNG or WebP. Switch cameras if supported. Choose an effect before or after capture. Adjust zoom and select a circle, heart, star or rounded sticker, or choose Square photo. Add text or emoji and preview before sending. The camera turns off after capture. Vynk sends only the finished image through the existing encrypted attachment flow. Stickers are transparent PNGs so older versions can also view them. Effects apply to captured stills and chosen photos. They do not filter live video calls.

Back up before updating. Install over the current app via ⋮ → Check for updates. Use Settings → Backup & restore → Compare with backup to check the data on your phone. Do not uninstall.

After npm test, run COMPOSER_TEST=1 CHROMIUM_PATH=/path/to/chromium TEST_APK=release/Vynk-5.11.0.apk node scripts/check-layout.cjs with Playwright. The test uses a generated video stream and audio signal. Real Android camera and audio testing is still needed.
## Vynk 5.10.0

Record a voice message with the microphone. Pause mutes the input track and stops the timer until Resume. The meter uses local microphone samples where Web Audio is available. The five-minute limit counts active recording time. Stop to preview, send or discard.

For regular audio, tap 1× to cycle through 1.5× and 2×. Vynk remembers the speed on this device. The current session can remember up to 100 paused positions. Sign-out or reloading clears positions. Listen-once messages bypass these controls. Switching conversations does not provide a floating audio player.

Double-tap a regular message body or double-click it on desktop. Choose an emoji or remove a reaction. Recent choices appear first on this device. The existing Message options → React command works with the same picker.

To update, back up your chats, then open ⋮ → Check for updates. The Android package identity and site origin are unchanged. To test, run npm test, then COMPOSER_TEST=1 CHROMIUM_PATH=/path/to/chromium node scripts/check-layout.cjs with Playwright. Add TEST_APK=release/Vynk-5.10.0.apk to test packaged interface assets. These checks use generated audio and simulated touch input.
## Vynk 5.9.3

Make a separate encrypted backup on each phone before updating. Include readable history. Keep each file and password on that phone. Use ⋮ → Check for updates and confirm the Android update. Cancel if Android asks to uninstall the existing app.

On each phone, open Settings → Backup & restore → Compare with backup. Select that phone’s pre-update .ccb file, enter the backup password on the phone and tap Compare without restoring. Current history is fetched through the usual authenticated API. The comparison happens locally. It does not send the file or password to the server. The comparison covers saved chats, message records (IDs, sender direction, timestamps, text and attachment names), individual styles, default wallpaper and colours, theme, call route and chat encryption preferences. It excludes attachment contents, Android permissions, app lock and anything absent from the backup. A row with no saved records is not tested. Changes since backup can cause differences.

Keep both backups. If a difference appears, check the relevant conversation or preference before attempting a restore. For a device test report, share only the installed version, category counts and any errors, without private chats, files, passwords or screenshots.

Run npm test and ANDROID_UPDATE_TEST=1 node scripts/check-update.mjs. Test the restart and backup comparison using CHROMIUM_PATH=/path/to/chromium PREVIOUS_APK=/path/to/Vynk-5.9.2.apk TEST_APK=release/Vynk-5.9.3.apk node scripts/check-link.cjs with Playwright installed. This local test uses simulated accounts. Physical installation requires the two phones.
## Vynk 5.9.2

Before installing from 5.9.1, create an encrypted backup using Settings → Backup & restore and keep the password safe. On each phone, note a readable old conversation, an individual wallpaper and your theme. Open the Android menu → Check for updates. Confirm Update. Cancel if asked to uninstall or clear storage.

After updating, open Settings → Check saved data. Verify the default theme and call route and select the same chat to preview its wallpaper and colours. Open the chat and check the earlier conversation. The screen reads current data on this device. It cannot certify that every older message is still available. A device key being loaded does not prove that it decrypts all messages.

The 5.9.2 Android updater adds Back up first for future updates. It rechecks the available version when returning from install permission settings. A superseded version requires a new confirmation. For the restart test, run npm test and then CHROMIUM_PATH=/path/to/chromium PREVIOUS_APK=/path/to/Vynk-5.9.1.apk TEST_APK=release/Vynk-5.9.2.apk node scripts/check-link.cjs with Playwright. Run ANDROID_UPDATE_TEST=1 node scripts/check-update.mjs with a JDK. Real-device installation testing remains pending.
## Vynk 5.9.1

Update directly from 5.9.0 with the Android toolbar’s ⋮ → Check for updates. Android must offer an update for the existing app. If it requires removal, cancel. Do not uninstall or clear storage. Use the backup feature before updating.

From 5.9.1 onward, a verified update downloaded while you switch apps can be installed later from the banner. A cached APK is checked again for length, hash, package, version and signing identity. A missing or damaged file is downloaded again. Vynk flushes the WebView cookies before opening the installer and shows the installed version after an upgrade. This release keeps the previous web origin and local storage names.

The physical-device check remains pending. On each phone, record the installed version, confirm a sample chat, wallpaper and settings, update in place, reopen Vynk and check the same items. For future releases, also switch apps during download and check the install banner when returning.

For the automated restart test, run npm test, then run CHROMIUM_PATH=/path/to/chromium PREVIOUS_APK=/path/to/Vynk-5.9.0.apk TEST_APK=release/Vynk-5.9.1.apk node scripts/check-link.cjs with Playwright installed. Use ANDROID_UPDATE_TEST=1 node scripts/check-update.mjs for file verification tests with a JDK.
## Vynk 5.9.0 Android updates

Install this APK over 5.8.3 once. Keep your original installation and data. Android must offer an update. If it asks you to uninstall, cancel and back up before investigating the package and signing certificate.

Use the Android top bar ⋮ → Check for updates or the sign-in screen. Refresh chats reloads the interface bundled with the installed APK. On launch and when resuming after six hours, Vynk checks the latest version and displays a button if a newer release exists. No installer runs automatically. Finish calls and sharing before updating. Android may ask you to allow Vynk as an installation source. Return to Vynk and confirm Update in the system installer. You can disable the installation permission afterward.

Release maintainers must increment versionName, versionCode and package.json, keep the same Android identity, publish the signed release and update the APK digest in scripts/embed.mjs. The site generates /android-release.json from that build. Run ANDROID_UPDATE_TEST=1 node scripts/check-update.mjs after npm test with a JDK. Verify the install prompt and upgrade on a physical Android phone before treating the device flow as tested.

## Release 5.8.3

The Android scheduler now skips previously acknowledged GPS fixes and listens for providers that become available during a share. The viewer subtracts network and decryption time from the remaining visibility window.

### Two-phone test

1. Update both phones, sign in with different test accounts and use a private chat. Choose a safe place and get both users’ consent. Opening the map shares the displayed coordinates with OpenStreetMap.
2. On A, select Attach → Location → Keep sharing when locked or closed. Start a 15-minute share and check for the ongoing notification.
3. Lock A. On B, open the live map, tap **Check updates for 2 minutes** and keep the map visible. Note the update count and longest gap. Closing the map clears this local check.
4. Unlock A and remove Vynk from Recents. Repeat the check on B. The notification on A should remain active.
5. Tap Stop sharing on A’s notification. Check that B loses access. Swap phones and repeat.

The check measures delivery only. It counts new server update timestamps after successful decryption. It cannot detect whether the sender locked a phone or removed a task. The local indicator says steady when at least six updates arrive in two minutes with no gap over 35 seconds. This is a diagnostic threshold. No test report or phone lock state is uploaded. A force stop, loss of GPS, battery restrictions or a lost connection can stop sharing. The server rejects updates after 60 seconds without a refresh.

Run `bash android/tests/check-live.sh` and `node scripts/check-receipt.cjs`. To exercise the two-minute monitor using test data after npm test, run `LIVE_LONG=1 LIVE_ANDROID=1 CHROMIUM_PATH=/path/to/chromium node scripts/check-location.cjs`. This closes the sender page and feeds the isolated server Java-encrypted simulated readings. Real phone testing remains outstanding.
## Release 5.8.2

A new Android location reading can trigger an upload after sleep even when the timer has been delayed. A short CPU wake lock covers the upload and expires after at most 16 seconds. A lost connection or a temporary gateway error can trigger two retries, after at least 4 and 8 seconds. A rejected session or an ended share stops updates. Server access expires after 60 seconds without a successful refresh.

Run `bash android/tests/check-live.sh` with a JDK to check the scheduling rules. For the device test, use two consenting accounts and avoid sharing a private address. On phone A, start a 15-minute share with background sharing checked. Verify the ongoing notification appears. On phone B, open the live map and watch the Updated time. Lock A for two minutes, then unlock A and swipe Vynk out of Recents for another two minutes. The update time on B should keep advancing in both cases. Tap Stop sharing on A's notification and check that B loses the map. Swap roles. Repeat with background sharing off to verify the first lock ends updates. A force stop should end access within 60 seconds of the last upload. Record device model, Android version and results without coordinates or chat screenshots.

These instructions describe the outstanding physical test. Automated checks use simulated GPS and do not certify any phone model.

## Release 5.8.1

In the Android app, open Attach → Location and select **Keep sharing when locked or closed** before choosing a duration. It starts unchecked. Allow notifications, then tap the duration again if prompted. Grant location access while using the app. Check that the ongoing Vynk notification appears before leaving. Use its **Stop sharing** action or the in-app button to end sharing.

The native foreground service uses GPS or the network location provider. It is designed to survive screen lock and swiping the activity away. It does not restart after force stop, reboot or process death. Battery restrictions, loss of signal, permission changes or network errors can end sharing early. The last point becomes unavailable after 60 seconds without updates. Opening a map sends coordinates to OpenStreetMap. No always-on location permission is requested.

Run LIVE_ANDROID=1 CHROMIUM_PATH=/path/to/chromium node scripts/check-location.cjs after npm test with a JDK installed. This uses a simulated bridge and actual Java encryption. For physical testing use two consenting accounts, compare updates after locking for two minutes and swiping away, then verify notification Stop, permission revocation, expiry and force stop. Repeat without checking the option to confirm foreground-only behavior.

## Release 5.8.0

In a direct chat or group, choose Attach → Location. Send a fixed pin or share a live point for 15 minutes, 1 hour or 8 hours. In the browser or with background sharing off, keep Vynk visible. In this mode, switching apps, locking, losing connectivity or selecting Stop sharing ends updates. The server rejects points after 60 seconds without a refresh. Disappearing messages can shorten a share.

Live points use the chat encryption keys. Opening the map discloses the displayed coordinates to OpenStreetMap. Recipients can save coordinates independently. There is no background tracking. Android users upgrading from 5.7.3 should install the signed update over the existing app and grant location permission when sharing.

Run npm test for worker checks and CHROMIUM_PATH=/path/to/chromium node scripts/check-location.cjs for two browser sessions with simulated GPS and a map fixture.

## Release 5.7.3

Install release/Vynk-5.7.3.apk as an update. Do not uninstall or clear storage. On Android, About Vynk now loads the installed activity label, icon and version from Android. Use Add Vynk to Home screen to request a new shortcut. The launcher controls the placement and appearance. If it does not support pinning, drag Vynk from the app drawer. Check the new shortcut before removing an old one.

For an isolated upgrade test, run npm test and then run scripts/check-link.cjs with Node, setting CHROMIUM_PATH, PREVIOUS_APK and TEST_APK. The test switches the packaged client files in the same Chromium profile and checks a message, device identity, theme, wallpaper and bubble colour. It does not run the Android launcher.

## Release 5.7.2

Install release/Vynk-5.7.2.apk over Vynk 5.7.1. The Android package and signing key remain unchanged. Vynk now declares the name and launcher artwork on the application, launch activity and launcher intent filter. It includes an adaptive icon, a round icon reference and five fallback image sizes. Open the Android toolbar menu and choose About Vynk to check the installed build.

If the app drawer shows Vynk but an old home screen shortcut still shows ConnectChat, remove only the shortcut and drag Vynk from the app drawer onto the home screen. Do not uninstall or clear storage. If the drawer still shows the old name after the update, restart the phone and check the installed version in Android Settings under Apps.

## Release 5.7.1

Share https://vynk.prajwal-9637.chatgpt.site/ to open the existing Vynk app. The browser changes to https://connectchat-akh-7ed05.prajwal-9637.chatgpt.site/ so browser storage, sign-in, chat keys and saved styles stay under the original origin. Use the same browser profile. The Android package, signing identity and API host are unchanged. Install release/Vynk-5.7.1.apk over 5.7.0 without uninstalling or clearing storage.

New invitations use the Vynk link. Both invite hosts are supported. Private pairing links still use the original host. The public-link directory contains the separate redirect worker. Deploy it independently of the main app. It uses no storage and accepts only GET and HEAD on the listed paths.

To check continuity with local test accounts, run npm test and then node scripts/check-link.cjs with CHROMIUM_PATH set to the Chromium executable. It requires Playwright and intercepts both hosts inside the test browser with in-memory workers.

## Release 5.7.0

ConnectChat Stable is now Vynk. Install release/Vynk-5.7.0.apk over 5.6.3 without uninstalling. The Android package, signing identity, server origin, backup formats and device key storage remain unchanged. Earlier names in historical release notes and internal identifiers are intentional.

The web download uses the signed APK in release/. The build verifies the file digest before embedding it. When preparing another version, build Android first, then replace the download artifact and update the filename and expected digest in scripts/embed.mjs and the download route, banner and tests. Run npm test to regenerate the hosted bundle.

## Release 5.6.3

- The Android listener only hands a ringing notification to a visible call screen for the same call. An idle screen or a delayed update for a previous call cannot silence a newer pending notification.
- Call alerts shows the last notification request for this listener session. It is local and does not certify that a ringtone sounded. Follow android/README.md for physical checks.

## Release 5.6.2

- If a hangup or decline is lost during a network change, ConnectChat retries it for the original call while the same account stays signed in. A sustained outage can still delay cancellation until timeout.
- The Android listener checks for new calls independently while a decline is waiting for the network. Pending declines stop on a session change.
- Run scripts/qa/cold.cjs with DROP_STOP=1 or DROP_STOP=decline against the local CALL_QA fixture to drop the first cancellation or decline. These are synthetic tests. See android/README.md for the separate physical checks.

## Release 5.6.1

- Call setup retries a lost offer or answer response once. The server recognizes the same accepted request on a recent active call without ringing twice. A different answer cannot take over an answered call.
- Declining an Android incoming notification clears that alert immediately, suppresses repeat notifications for the same call in the running service and retries delivery twice if the network drops. A prolonged outage can still leave the caller waiting for timeout.
- Local tests exercise signaling, synthetic media and native alert logic. Physical Android ringing, manufacturer power restrictions, public TURN reachability and Wi-Fi to cellular calls still require the two-phone check in android/README.md.

## Release 5.6.0

### Recording and sending

Tap the microphone to record up to five minutes. Stop recording, play back the clip and choose Send voice message or Discard recording. For single playback, choose View once → Record voice once and confirm Send for one listen after review. Closing the recording dialog or hiding the page before sending discards the recording. If a microphone permission request completes after cancellation, its stream is released. Closing after an upload begins cannot recall a sent message.

Attachments use the caption and quoted reply selected at the start. Later typing stays in the composer. A pending text send is tracked per conversation, and emoji insertion respects the cursor or selection. When offline, a connection notice offers Retry. Retry refreshes chat data without sending a draft. Drafts are kept in memory for the current tab and can be lost on reload or sign-out.

### Regression checks

Run npm test to build the Worker, then run scripts/check-layout.cjs with Node and Playwright, setting CHROMIUM_PATH to Chromium. Set COMPOSER_TEST=1 for the caption race, microphone cancellation and preview, one-listen recording and offline checks. Set PHOTO_TEST=1 separately for profile and multi-photo status tests. Add TEST_APK=android/out/Vynk-5.7.0.apk for packaged interface checks. Use a fresh local development server on port 3398 for each of check-backup.cjs, check-large.cjs, check-theme.cjs and check-individual.cjs.

The backup test now filters encrypted messages by their IDs, then verifies that recovered local copies merge with their original rows. A replacement device without older keys uses the restored copies until encrypted history has been transferred. Browser fixtures do not verify hardware-dependent Android behavior or closed-app alerts on a carrier network.
## Release 5.5.2

The app can now start sending media over the compatibility route while the optional fallback signal is still waiting for a response. Network candidates are sent independently so one slow request cannot hold up the rest. Requests for call setup and signaling now have time limits. The Android listener cancels stale ring checks on network changes and checks more often during ringing to dismiss canceled calls sooner.

### Calling tests

The loopback fixture reproduced a stalled pickup in 5.5.1 when the fallback request stayed pending. For a regression check, run the local fixture with CALL_QA=1 and PORT=3286, then use STALL_HINT=1 TEST_APK=android/out/Vynk-5.7.0.apk node scripts/qa/cold.cjs with CHROME_BIN pointing to Chromium. The receiver opens after ringing starts. The fixture checks that media exchange begins within three seconds of entering compatibility mode and then checks two-way synthetic media. It does not measure end-to-end call setup time.

The APK interface passed simulated voice and video calls over local TURN, direct WebRTC, compatibility mode, blocked WebRTC and a stalled fallback request. The Android notification, two physical phones, mobile coverage and real camera and microphone behavior still need physical verification. The signed app has a user-enabled Android listener. Swiping away the app and using Force stop are different actions. Reopen the app after Force stop.

For a two-phone check, see android/README.md and the optional strict observer below. Use separate accounts for calls. Keep Call alerts enabled on the receiving phone.
## Release 5.5.1

Incoming calls now stay under the Android listener’s control during cold startup and unlocking. The app acknowledges readiness after a successful refresh and, for an incoming call, after scheduling the visible call screen. If those acknowledgements stop for ten seconds, the listener resumes checking. Missing cookies get a short retry window after service startup. An expired session still requires sign-in. Network state requests time out so a stalled request can be retried.

The client dispatches incoming signals before waiting for read receipts. Answering during candidate exchange no longer starts another ringing timer. The call test now loads the APK’s own index and checks that its call scripts were actually used.

### Verification

The 5.5.1 APK interface ran in Chromium against the local test worker. Eight simulated voice and video calls used synthetic media. Each receiver started after the server reported ringing. Both media directions were checked with forced local TURN, forced compatibility mode, normal WebRTC negotiation and simulated blocked WebRTC with fallback. The Java tests exercise expiry, startup readiness, app lock and restart decisions. The notification handoff was simulated. These tests do not prove that Android will wake a particular phone, that a public relay is reachable from a carrier or that a physical microphone, camera or speaker works.

### Two-phone test still required

Use separate accounts in a direct chat. In the Android toolbar, enable Call alerts, grant notifications and use Test ringtone. Keep the listener notification active. Leave the receiving app by swiping it from Recents, lock the screen and wait. Do not force-stop the app. Put one phone on mobile data with Wi-Fi disabled and the other on Wi-Fi. Verify both voice and video calls, including unlock, answer, two-way media for at least 60 seconds and hangup. Reverse the phones and repeat. Try a decline from the notification and a cancellation before pickup. The optional android/check-ringing.py observer checks notifications only. See android/README.md.
## Release 5.5.0

### Use the same chat account on your phone and laptop

1. Update the phone and open the public site on the laptop. Sign in to the same username on both. Wait for the inbox to appear on each. New messages to registered devices appear automatically while connected.
2. On the new device, open Settings → Linked devices. Read the 12-character device code.
3. On the device that can already read your older messages, open Settings → Linked devices and enter the other device’s code. Only use a code you can see on your own device. Choose Send older chats and leave the dialog open until it finishes. Repeat after interruption if needed.
4. Reopen the conversation on the new device. The original message order, reactions and replies stay in the same server chats. For missing history from different devices, repeat from each device that can read those records.

The code identifies the destination public key. It does not grant sign-in or recover a lost key. Historical transfer uses the existing ConnectChat envelope implementation and creates a separate encrypted copy for the target without sending its plaintext or a private key to the server. It covers readable hosted encrypted text, polls and attachment details. The original attachment must still be available. Deleted, expired, view-once and local-only restored records are excluded. If no device can read an older message, you need a previous backup. Private themes and local-only backups remain device-specific. Sign out on shared devices. The app has no independent security audit.

### Performance and testing

Versioned web assets reduce the initial script and stylesheet requests from 16 to 2 and support repeat-visit caching. Personalized API responses stay uncached. Media near the chat viewport loads first. The app avoids repeated decryption on unchanged messages and groups media layout adjustments into animation frames. Short transitions respect reduced-motion settings.

Self-hosted deployments require drizzle/0014_device_history.sql after migrations 0000–0013. Run npm test, then run the following with Playwright installed and CHROMIUM_PATH pointing to Chromium.

- node scripts/check-startup.cjs uses a simulated 120 ms link and records DOMContentLoaded for an unauthenticated page with a local API stub. Set BASELINE_WORKER to an older built worker to compare.
- SYNC_TEST=1 node scripts/check-layout.cjs tests independent sessions with the in-memory Worker. Add TEST_APK=android/out/Vynk-5.7.0.apk to use the packaged phone interface against the laptop web build.
- node scripts/check-layout.cjs exercises the message list, media, read receipts, polling, navigation and reduced motion.

These simulations cannot establish performance, biometrics or closed-app ringing on physical phones.
## Release 5.4.0

The chat keeps unchanged media players in place during updates. Scroll up to reveal a jump to latest button. Swipe the inbox filters horizontally. Reduced motion follows the device setting.

## Release 5.3.0

On an ordinary voice message, tap Transcribe, select हिन्दी (Hindi), ଓଡ଼ିଆ (Odia) or English and confirm. The last language is remembered per account on this device. Messages up to five minutes are supported. View-once messages stay excluded. Treat the transcript as a draft and double-check names and numbers against the audio.

Speech recognition runs locally without a paid API. Use Wi-Fi for the first download of each language (about 505 MB for Hindi, 210 MB for Odia and 45 MB for English). The browser can evict cached files. Remove downloaded Hindi and Odia models from the transcription dialog to reclaim storage. Low-memory devices may fail to load a model even with enough free storage.

The app downloads AI4Bharat IndicConformer models under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We use the [Hindi ONNX export](https://huggingface.co/trysem/indicconformer-120m-onnx) by sulabhkatiyar via trysem and [Odia INT8 conversion](https://huggingface.co/sachinmallick/openflow-odia-asr-int8) by sachinmallick, unchanged from these repositories. Microsoft ONNX Runtime Web 1.22.0 (MIT) runs inference. See local/public/indic-worker.js for exact revisions, checksums, feature extraction and CTC decoding.

For Chromium regression tests with Playwright, mirror the worker downloads in a directory as hi.model.onnx, hi.vocab.json, or.model.onnx, or.vocab.json and the original three ort runtime filenames. Add Google FLEURS test clips 10011266027513218401.wav (Hindi) as hi.wav and 10032896167284103272.wav (Odia) as or.wav. Run `ASR_DIR=/path/to/fixtures CHROMIUM_PATH=/path/to/chromium node scripts/check-indic.cjs`. Add TEST_APK pointing to the signed APK to exercise its bundled web assets. This checks sample keywords, not general accuracy or performance on Android hardware.

## Release 5.2.0

Choose the conversation menu → ① View once in a direct chat or group. Choose a photo, video or audio file up to 10 MB, or record a voice or video message. Tap the microphone stop button after recording a voice message. Confirm before sending. The sender cannot reopen a sent item. Every recipient gets one opening across their account. Leaving the viewer ends access. An interrupted download after the server grants access still uses the opening. Unopened media expires after 14 days or earlier under the chat timer. View-once items are excluded from backups, ordinary downloads, collections, pins and transcription. The service tries to remove the encrypted object after the last recipient claims it. This cannot stop screenshots, recording with another device or a modified client retaining a copy. Update both devices before use.

Choose Transcribe under a regular voice message and confirm Transcribe in English. English recordings up to five minutes are supported. Recognition runs in a separate local worker using Vosk Browser 0.0.8 and the small US English 0.15 model. The engine and model are downloaded from jsDelivr and ccoreilly.github.io (about 45 MB total). Downloads may repeat if the browser clears storage. These hosts receive ordinary network request metadata. The app does not upload audio for transcription. The transcript is temporary and may contain errors. Some devices and browsers may lack sufficient memory or worker support.

Self-hosters must apply drizzle/0013_once.sql before deploying. npm test checks per-recipient claims, concurrency, expiry and alternate download routes. The Playwright layout test covers an encrypted one-time photo. For an optional English recognition check set ASR_DIR to a directory containing cdn.js (the pinned vosk-browser script), en.tar.gz (vosk-model-small-en-us-0.15.tar.gz), and test.wav (alphacep/vosk-api python/example/test.wav). Run scripts/check-layout.cjs with node and CHROMIUM_PATH set. The test supplies the downloaded engine and model locally and checks transcription of an encrypted voice message. Physical Android devices were unavailable.

## Release 5.1.0

- Open the ⋮ menu on a message to pin it for 24 hours, seven days or 30 days. Up to four messages can be pinned per chat. Anyone in a direct chat or group can pin or unpin for everyone. Only the channel owner can change channel pins. Deleting or expiring a message removes it from the banner. Tapping the banner opens the list, where Show in chat loads older pages as needed.
- Open conversation search and choose Date. Results use the local calendar day, include earlier server history and open in context. Local-only restores are outside this server search.
- Open the chat menu and choose Video message. Allow camera and microphone access, then record up to 60 seconds. Preview, re-record or send. The usual attachment size limit and conversation encryption settings apply. Closing the preview discards the recording.

Self-hosters must apply drizzle/0012_message_pins.sql before deploying the new worker. It adds a table of message references and expiry times, with no second copy of message bodies. Tests cover two-account encrypted pinning, membership checks, expiry, limits, calendar filtering, and synthetic camera capture on both web and APK scripts. Physical Android camera behavior was not tested.

## Release 5.0.0

Use Settings → Call connection → Automatic on both devices for direct HD calls. Existing preferences are retained. The 30 fps camera limit remains in place. The sender avoids a second frame-rate cap, allows up to 3.2 Mbps video and requests a 65 ms receive buffer where supported. Automatic can use the free relay allocation or switch to encrypted HTTPS. Higher quality can increase data use. WebRTC frame rates use the browser's count of presented frames when available.

### Two-phone notification observation

Enable Call alerts and notifications on both devices. Use different signed-in accounts with an existing direct chat. Connect one phone to Wi-Fi and the other to mobile data. Swipe away the receiving app, leave its listener running and lock the screen. Do not force stop it. With two authorized USB devices and adb on PATH, run python3 android/check-ringing.py --receiver SERIAL using the receiver identifier from adb devices. Place a call from the other phone when prompted. Repeat for video and switch directions. The script checks only for the listener and incoming notification records. It cannot confirm audible ringing, physical screen state, network selection or actual media delivery. Some Android versions restrict notification diagnostics. The parser was checked with sample records. Real phones were unavailable in the build environment.

### Reproduce the video test

Generate the numbered 720p test source with python3 scripts/qa/camera.py > /tmp/camera60.y4m. Set CHROME_BIN and TEST_APK to the Chromium and signed APK paths. With coturn and Playwright installed run WINDOWS=4 VIDEO_ONLY=1 DIRECT_HD=1 Y4M=/tmp/camera60.y4m bash turn/cold.sh. The two Chromium sessions use APK JavaScript, synthetic audio and a local connection. After a ten-second warmup the harness measures decoded frames in four consecutive eight-second windows. The screen readout covers shorter intervals. Phone and carrier performance can differ.

The final direct-call run measured 29.83, 28.98, 29.59 and 29.68 decoded fps on one side and 29.84, 29.23, 29.71 and 29.69 on the other. Both sides reported 1280 × 720 at every sample, zero new dropped frames and zero new freezes across these intervals. Short display readings ranged from 27 to 30 fps. This is near the target with no guarantee of a constant 30 fps. No Android hardware was connected.

## Release 4.9.9

For the best chance of 720p on a direct call, update both devices and choose Settings → Call connection → Automatic on each phone. WebRTC requests 1280 × 720 at 30 fps and prioritizes resolution where supported. Encrypted HTTPS skips external ICE servers and can also negotiate HD if both phones support it. Camera dimensions, processor speed, battery restrictions and network quality can reduce resolution or frame rate. The receiving display shows incoming dimensions and recent frame rate during video. It counts browser video callbacks or rendered pictures, which can be fewer than the frames decoded. HD can increase battery and data use. No paid service was added.

The HTTPS sender checks support on both sides before increasing dimensions. Smaller cameras keep their native size or lower. The receiver accepts landscape and portrait HD only within the negotiated dimensions. Audio retains its packet allowance. The sender scales back after repeated oversized packets and when responses are slow. Older clients continue using the earlier video formats.

### Repeatable tests

Use Node.js with Playwright and Chromium, Java for Android checks, Python 3 and coturn. Build the app first. From the project root, generate a moving frame-numbered camera fixture with python3 scripts/qa/camera.py > /tmp/camera.y4m. Set CHROME_BIN to Chromium and TEST_APK to the full path of the signed APK. Run Y4M=/tmp/camera.y4m DIRECT_HD=1 VIDEO_ONLY=1 bash turn/cold.sh to measure native inbound framesDecoded over eight seconds in the local WebRTC harness. This requires a loopback-only test relay. For the HTTPS test use PORT=3286 CALL_QA=1 node scripts/dev.mjs and in another shell Y4M=/tmp/camera.y4m HTTPS_ONLY=1 node scripts/qa/cold.cjs. It adds 210 ms of request delay and measures distinct frame markers from decoded video. The strict HD performance check may fail on busy hardware. The test source is synthetic. Neither test exercises an actual Android notification or a carrier network.

### Results for 4.9.9

The direct WebRTC call held 1280 × 720 at both sampling points. After a ten-second warmup the two receiving sessions decoded 28.71 and 28.20 fps across the next eight seconds. End-of-window display callbacks showed 24 and 26 fps. In a separate HTTPS run, 155 and 137 decoded images were 1280 × 720, with 17.21 and 15.89 distinct fps respectively. These figures fall short of sustained 30 fps. The HTTPS benchmark keeps the strict performance check separate from successful two-way audio and video delivery. To collect both sets of measurements even when below target, use DIAGNOSTIC=1.

### Physical phone check still required

Use different signed-in accounts in the same direct chat, one on Wi-Fi and one on mobile data. Enable Call alerts and notifications on both phones. Check the listener notification, then swipe the receiver away and lock its screen. Wait at least one minute. Make a voice call, check the actual ringtone, answer, verify two-way audio and hang up. Repeat with video, checking the receiving resolution and rate on each side after ten seconds. Reverse the roles and repeat. Record phone model, Android version, call mode, ring delay and observed picture quality. Force stop and disabled notifications can prevent alerts. No physical phones were connected for this release.

## Release 4.9.8

Encrypted HTTPS video now targets 30 fps using VP8 when both devices support WebCodecs and live video track processing. Each 300 ms exchange starts a new independently decodable group. The receiver schedules compressed frames and releases each decoded surface after drawing. The picture budget remains 36 KB per request, with space reserved for audio. Phones with slower connections, Data Saver, missing codec support or older versions can use lower frame rates and smaller pictures. This release adds no new hosting service. Higher frame rates can increase battery and data use.

### Measured playback

Two Chromium sessions running the signed APK scripts used a synthetic 1280 × 720 canvas drawn every 33 ms. A changing eight-bit marker was read back from decoded pictures to count distinct frames. With 210 ms added to each media request, the two sides displayed 30.24 and 30.36 distinct frames per second at 640 × 360 over about eight seconds. The 95th percentile frame intervals were 38 and 37 milliseconds. This measures local browser playback with simulated delay. It cannot verify actual camera speed, physical Android notifications, carrier routing or long-call performance.

To reproduce, build and start the QA server on port 3286 as described below. Set TEST_APK to the signed 4.9.8 APK and run HTTPS_ONLY=1 node scripts/qa/cold.cjs with a Chromium build supporting WebCodecs. Set OLDER_APK to 4.9.7 to check compatibility or SLOW_LINK=1 for 720 ms delay. The physical phone steps are in the two-phone acceptance test below. Use version 4.9.8 on both phones for the highest available frame rate. Test the receiving app swiped away, with the foreground listener still enabled. Verify actual audio in each direction, moving video, notification sound, and end-call handling.

## Release 4.9.7

Install this update on both phones to enable smoother encrypted HTTPS video. No extra service or subscription is required. The sender fits up to five pictures in the existing 36 KB picture budget per 300 ms exchange. Playback spaces the pictures apart and drops outdated pictures when requests bunch up. Detailed scenes may use smaller pictures. Low bandwidth and supported Data Saver settings can reduce the frame rate. Camera and CPU use can increase. WebRTC requests up to 30 fps with motion priority when available. 4.9.6 peers retain two-picture mode.

### Playback test

With 210 ms added to each media request and a synthetic moving 1280 × 720 canvas at up to 30 fps, two browser sessions running 4.9.7 APK scripts decoded 640-pixel-wide frames at 16.00 and 16.32 fps. The same test with 4.9.6 gave 6.63 and 6.61 fps. The 95th percentile gaps between loaded pictures were 88 and 74 ms for this build and 189 and 174 ms for 4.9.6. These short measurements count loaded images. They cannot establish Android camera quality, locked-screen ringing or physical network performance.

Use the browser harness in the following section with TEST_APK pointing to the signed 4.9.7 APK. For comparison set TEST_APK to 4.9.6 and BASELINE=1. To test mixed versions use 4.9.7 with OLDER_APK pointing to 4.9.6. See the two-phone acceptance test below for checks requiring actual hardware.

## Release 4.9.6

One-to-one video calls now request up to 1280 × 720 capture when supported. Actual WebRTC resolution depends on the camera and connection. Encrypted HTTPS mode sends up to two independently compressed frames per 300 ms packet between updated clients. Each picture can reach 640 pixels on the long edge. Both pictures share a 36 KB budget to leave space for audio. Older clients use single pictures. Slow responses or a browser Data Saver signal reduce capture to one smaller picture per packet. Detailed scenes can reduce resolution. Data use and battery use may increase.

### How to reproduce the browser check

After running the build and installing Playwright, run PORT=3286 CALL_QA=1 node scripts/dev.mjs in one terminal and HTTPS_ONLY=1 node scripts/qa/cold.cjs in another. Set CHROME_BIN to your Chromium executable if needed. Set TEST_APK to an APK to exercise its bundled JavaScript. Add BASELINE=1 when measuring 4.9.5 and SLOW_LINK=1 for the delayed 4.9.6 test.

With a synthetic moving 1280 × 720 canvas and 210 ms of added media request delay, the two browser sessions decoded 640-pixel-wide pictures at 6.68 and 6.66 fps. The 4.9.5 APK assets produced 320 pixels at 3.36 and 3.34 fps in the same harness. These short tests start the receiver after the call is ringing. They do not measure real camera performance, Android notification delivery or physical network traversal. Use the two-phone steps below to check those separately.

## Release 4.9.5

New one-to-one calls on supported clients default to encrypted HTTPS media. This path uses local WebRTC negotiation with an empty server list and skips external STUN and TURN. It requires a working HTTPS connection to ConnectChat on both phones. Video is low frame rate and audio may lag. Use Automatic for higher quality where WebRTC works. Existing connection preferences remain saved. The separate TURN test can still report 701 on a blocked network. The server briefly buffers encrypted packets. The call keys have no independent identity verification.

### Two-phone acceptance test

1. Install the signed update over Stable on each phone. Keep app data. Sign in with different accounts that have an existing direct chat. Select Settings → Call connection → Encrypted HTTPS on both.
2. Grant microphone and camera permissions. On the receiving phone enable Call alerts in the app toolbar, allow notifications and verify that the ongoing listener notification appears. Check the incoming calls channel has sound.
3. Connect one phone to Wi-Fi. Disable Wi-Fi on the other and use mobile data. Swipe the receiving app away, lock the screen and wait a minute. Do not use Force stop.
4. Call from the other phone. Check ringing on the locked phone. Open the notification, unlock and answer. Speak on each side for a minute, check for gaps and hang up. Repeat with video and verify moving pictures in both directions. Swap phones and repeat. Record Android version, ring time and any missing sound or frames.
5. Reboot with alerts enabled, unlock once, confirm the listener returns and repeat. Disable alerts, reboot and confirm it stays off. The receiver requests restart only for enabled alerts with notification access after boot or app update. Expired sign-in, Android restrictions, battery controls and force-stopping can prevent calls. Reopen and check Call alerts if the listener is missing.

These steps require physical phones. The automated tests use browser sessions, generated audio and video, and Java lifecycle checks.

## Release 4.9.4

The hosted app uses both ExpressTURN and Metered. The server supplies their TURN endpoints after account and contact checks. No live credentials are included in these files. ExpressTURN uses UDP and TCP on port 3478 and Metered provides additional transports on ports 80 and 443.

Choose Settings → Call connection → Automatic on each phone. Run Check TURN on this network. A passing provider remains available when another reports 701. If every provider fails, Automatic prefers the existing encrypted HTTPS compatibility path on supported devices for five minutes. This fallback has lower video quality and requires both participants to support it. A successful probe, a detected connection-type change, an online event or timeout clears the preference. Manual WebRTC-only and TURN-only selections do not use the HTTPS fallback. Switching to HTTPS cannot make a blocked TURN server reachable.

The background listener is separate from media routing. Enable Call alerts and notifications, leave the listener running and follow turn/METERED.md. Tests in this release use synthetic media and simulated receiver startup, with no physical phones attached. In the test network the external ExpressTURN probe returned ICE 701. A local coturn result does not establish public TURN reachability.
## Release 4.9.3

The public Android and web clients support an additional ExpressTURN server on UDP and TCP port 3478 alongside the two Metered routes on ports 80 and 443. ExpressTURN requires a separate free account. The build does not contain any live relay secrets.

1. Open [ExpressTURN](https://www.expressturn.com/) and use the free plan. Obtain a dedicated TURN credential for ConnectChat.
2. Store EXPRESS_TURN in the site secret settings as a JSON array of three strings in this order — the assigned hostname under expressturn.com without protocol or port, the TURN username and the TURN password. Use the relay credential, never your dashboard password. Redeploy the same server version. Keep METERED_ICE_PAIR configured to retain both providers. Remove EXPRESS_TURN and redeploy to revert.
3. In Settings → Call connection, confirm the configured names and select Check TURN on this network. Results appear separately. A returned packet confirms transport on that network. Error 701 means a server was unreachable on the test path. It may occur alongside a working path. Keep both phones on Automatic for fallback. Use Test TURN only for a controlled test, then return to Automatic.
4. For background delivery, complete [the two-phone checklist](turn/METERED.md). The recipient must keep the Android listener enabled. An Android force stop prevents background reception. No public provider or real-phone success is implied by local tests.

The server requires an eligible direct conversation for diagnostics and checks the specific contact for actual calls. Authorized clients receive reusable TURN credentials. Monitor both quotas, revoke credentials if misused and rotate the corresponding deployment secrets. No payment or automatic upgrade is required by the application.

To reproduce the injected failure test on a workstation with coturn, Chromium, Node 24 and Playwright, build the server and run FAIL_ONE_RELAY=1 CHROME_BIN=/path/to/chromium bash turn/cold.sh. The simulated ExpressTURN endpoint fails and an isolated local relay can still carry audio and video. The test never sends fixture credentials to a provider.
## Release 4.9.2

* Metered global TURN results now also supply the corresponding standard free-plan endpoints on ports 80 and 443. The relay check waits for a working route even if another candidate reports 701. When gathering finishes without a connection after a TURN reachability error, Automatic mode can switch to the encrypted HTTPS fallback sooner. Keep both clients in Automatic for this behavior.
* The connection check verifies an unblocked direct conversation on the server. It does not call that person or return a contact ID. The check and actual calls have separate request limits. The server continues to deny unauthorized or blocked calls. Provider rejections and service rate limits are reported separately.
* Non-JSON HTTP errors now show a connection or access message. A hosting or network 403 may still require the host or network administrator. Connection errors do not establish that the credentials are invalid.
* Android and browser clients share the connection logic. Back up the existing installation and update in place. Follow the two-phone procedure in turn/METERED.md. Opening the receiver after a simulated call starts cannot verify Android background delivery.

## Release 4.9.1

The connection test in Settings → Call connection now displays the measured relay round trip and distinguishes unavailable credentials, no relay allocation and a packet timeout. During a call, look for WebRTC · TURN relay, WebRTC · Direct or compatibility mode. Only the first confirms an actual relay path. Keep Automatic selected for everyday use. Android handles an alert service shutdown during task removal and resets stale failure counts when the app is foregrounded.

The public deployment uses the Metered Global 500 MB monthly trial without card verification. Relay traffic stops at the limit. This is a shared application allowance. The provider API key belongs only in server secrets. Authenticated clients with an eligible direct contact receive the TURN username and password needed for WebRTC. Monitor usage and rotate these credentials if misused. The APK and ZIP do not provision credentials for a separate installation.

### Verification boundaries

Six simulated calls passed with the receiver started after ringing, covering local coturn, direct WebRTC and compatibility mode for both voice and video. Native Java ring-window tests passed. The workspace retrieved four TURN endpoints from Metered but its browser reported ICE 701 and could not allocate an external relay. No physical Android phones were available. See [the field test](turn/METERED.md) before relying on background ringing. TURN carries media. Android call alerts depend on the foreground listener and notification permissions.

## Release 4.9

The hosted web client and 4.9 APK encrypt outgoing chat messages and edits, file names, captions, photos, videos, audio, documents, and poll questions and options before upload. Each device has an IndexedDB key. All chat members need a registered device. Missing keys block sending. Open the latest client on each device before sending. Back up before reinstalling or clearing app storage. New devices cannot decrypt past messages without a readable backup. Attachment captions cannot be edited after sending.

The CC2 envelope uses P-256 ECDH, HKDF and AES-GCM via Web Crypto. CC3 separates structured payloads from plain text and protects an independent random AES-GCM key for each file. This experimental scheme trusts the server's device directory, has no independent key verification or forward secrecy, and has not been audited. It does not authenticate sender identity independently of the server. Device registrations persist across logout. Status, profiles, reactions, membership, sizes, timing and poll voting records remain service-visible. Older releases can still send plaintext. Older history is unchanged. These changes apply to the hosted application, not the standalone local demo.

### Calls

See [Metered setup and the physical phone checklist](turn/METERED.md). The separate local coturn test uses temporary loopback credentials. The simulated browser call suite opens the receiver after ringing and measures audio and video. A successful run cannot establish Android wake-up or cross-network delivery. The Android listener requires notification permissions and Call alerts. Android force-stop prevents reception until the app is reopened.

## Previous release

Stable 4.8 added three features to the hosted app and the Stable Android client.

* In a chat, open the chat menu and choose **Add to favorites**. Favorite direct conversations also appear under **Calls**.
* Choose **+ List** in the Chats filter bar or **Settings → Chat lists**. Create up to 20 custom lists with individual chats and groups. Swipe the filters horizontally to see more. Lists sync privately with the account. Deleting a list keeps all its chats.
* Choose **Create poll** in the chat menu. Add 2–12 unique options. Allow multiple answers if needed. Tap a selected option again to withdraw it. **View votes** shows names and choices to members. Results count current members. Update both devices for encrypted polls.

Apply migration 0011 after the earlier migrations before using the new server. Back up before updating. Android uses the same Stable package and signer as 4.7. A 4.8 server is required for the new features. Lists and live vote records are server data and are not included in portable chat backups.

### Comparison and limits

[Custom lists](https://blog.whatsapp.com/focus-on-what-matters-with-custom-lists) and [polls](https://about.fb.com/news/2023/05/whatsapp-polls-updates-sharing-with-captions/) informed the feature review. Dedicated poll search and vote notifications remain future work. See 4.9 above for current encryption coverage. See the 4.9.1 deployment notes for current TURN status.

Stable 4.7 adds **Settings → Call connection → Check TURN on this network** when TURN is configured. The check runs a relay-only data channel round trip without ringing another account. In the Android app, Settings → Call alerts now shows notification or background listener status.

Stable 4.6 improves background call alerts, network reconnection checks and call handling across multiple devices. See [Android call verification](android/README.md#stable-46-call-verification) for the test procedure and limitations.

Stable 4.5 adds phone navigation tabs, updated sign-in and Settings, a clearer first chat screen and Android Back navigation. Read receipts acknowledge messages only through the last message loaded. Run `node scripts/check-layout.cjs` after the build with Playwright and Chromium available for isolated UI tests. Set TEST_APK to the signed APK path to exercise bundled web assets.

Open **Settings → App Lock** to require verification on return. See [App Lock](RECOVERY.md#app-lock) for device requirements and testing.

See [Account recovery](RECOVERY.md) for PIN, one-time codes, QR approval, biometrics and passkeys.
See [Google sign-in setup](GOOGLE.md) for the optional sign-in method and required free web client ID.
Read [BACKUP.md](BACKUP.md) for the 3.6 transition and encrypted backup instructions. Keep 3.6 installed. Stable 5.6.1 updates Stable 3.7 through 5.6.0 in place. See [UPDATES.md](UPDATES.md) for the release process.

## Theme

In Settings → Appearance, choose Light, Dark or Deep AMOLED Black. The selection is saved on this device. Black removes the chat pattern and uses solid black surfaces with contrasting message bubbles.

In Appearance → Wallpaper & bubble colours, choose a built-in wallpaper or Photo, adjust dimming and pick separate sent and received colours. Save applies your choices across chats for this account on this device. Reset followed by Save restores theme defaults. Photos are resized and stored in local browser or app storage. Clearing storage removes these preferences.

For a single conversation, open its menu and choose Wallpaper & bubble colours, or select Settings → Appearance → Individual chats. Only this account on this device sees your changes. The ↺ control follows the main default for that setting. Reset and Save removes the custom style for that chat. Each chat photo is stored locally in IndexedDB.

## Search music

Select Updates → My status → Add photos & videos → Search music. Choose Bollywood, Hindi or Odia, then Preview and Add song. New posts include audio directly. Older posts with song links retain those links until they expire. Film hits are not included. Choose audio accepts a file you have permission to use.

The 24 built-in choices include 21 synthesized arrangements, Dhol Ki Raat (an original Bollywood-style instrumental) and two licensed recordings. Their 75-second excerpts start at 00:40 of the originals. They were trimmed, faded, volume normalized and converted to mono MP3. Status clips are further trimmed, converted to WAV and may loop. The two ShareAlike selections require agreement before attaching them. Only use them with visuals and captions you can offer under the stated license. Credits are included with each post and count toward the 700-character limit. Recipients can reuse the licensed work even after the status expires.

- [Binbataye](https://commons.wikimedia.org/wiki/File:Binbataye_Hindi_pop.oga) by Gadadharadas, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- [Dhumpa Sangitare Bali](https://commons.wikimedia.org/wiki/File:Dhumpa_Sangita_of_Khandapada,_Odisha_by_Gadadhara_Dhumpa_Parisada.ogg) by Gadadhara Dhumpa Parisada, recorded by Prateek Pattanaik, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Typed searches beyond the three categories also check Wikimedia Commons for CC0 recordings. Results may include non-music audio. The included choices remain available when Commons is unavailable.

Tap Preview to hear the first 15 seconds. Tap Add song to attach it, then adjust the start time before switching to another item. Closing search without adding leaves your previous music intact. Playback support depends on the browser and device. The local development server runs the same API as the live site.

## Music and automatic playback

Under Updates → My status → Add photos & videos, select a photo or video and use Add music. Choose the included Daybreak tune or select a compatible audio file you have permission to share (up to 12 MB and five minutes). Adjust the start time for your own audio before switching items. Each item can have its own music. Only the selected audio clip is uploaded. Photos with music play for up to 15 seconds. Video soundtracks use up to 30 seconds and loop in place of the original sound until the video ends.

Open an update to continue through that person's posts in order, or select Play all updates to watch across authors. Text and silent photos advance after seven seconds. Use the playback or sound controls if the browser blocks automatic playback.

## Multi-item Status, likes and replies

Select Updates → My status → Add photos & videos. Pick up to 10 files together, or use Add more. Tap each number to preview the item and add its caption. Remove drops the selected item. Post publishes separate 24-hour updates. Keep the editor open while posting. After a reported failure, previously confirmed items are removed from the upload queue. If the network disconnects before confirmation, check Updates before retrying.

Tap a contact’s Status and select the heart to like or unlike it. Only you and the author see your like. The author sees a heart beside your name in the viewer list. Interacting with the heart records a view. Type a private reply and press Send. The reply includes an excerpt of the Status text and follows your direct chat’s message expiry settings, independently of the Status. Photos and video are not copied into the reply.

## Video Status and viewers

Use Updates → My status → Add photos & videos to select an MP4 or WebM file up to 16 MB. Preview and add a caption before posting. Video is stored in its original format, including any metadata. Playback depends on device codec support. Status expires after 24 hours. Keep videos appropriate for your conversation contacts.

Open your own posted Status to see viewer names, usernames and first-view times. Each account appears once. Views are recorded when a contact opens text, loads an opened photo or starts video playback. Browsing thumbnails does not count. View reporting requires a connection and a compatible client. The author is excluded, blocked accounts are hidden and earlier views cannot be reconstructed.

## Photos on the hosted site and Android

Open Settings → Profile → Add photo and save. Profile photos are center-cropped to a square. Open Updates → My status → Add photos & videos for a photo with an optional caption. Status expires after 24 hours. Select your own posted update to delete it. Contacts who share a conversation can view photos unless either person has blocked the other. The server stores photos without end-to-end encryption. Image files up to 25 MB are decoded on the device and compressed to JPEG. Choose JPG or PNG if your browser cannot decode a camera format.

## Free TURN provider and call testing

Read turn/METERED.md for the optional Metered setup and cross-network checks. The free provider requires an account and server-side configuration. Settings → Call connection → Test TURN only disables fallback for verification. Return to Automatic afterward.

## Android and self-hosted TURN

The android folder contains the Java WebView client and a native, user-enabled incoming-call listener. Read android/README.md for installation, permissions, testing and build instructions. Use the separate signed APK supplied with this ZIP. The turn folder contains a coturn installer, configuration generator, and loopback relay test. Read turn/README.md before running the installer. A separate public server and a trusted TLS certificate are needed for live TURN. No public TURN host is included. Without a relay, the hosted app uses WebRTC and the existing HTTPS fallback.

## Using the public website

Create your own account with a unique username and password. Accounts use usernames, without phone verification. The account holder chooses the display name. Confirm a new contact’s username separately before trusting them. Configure account recovery before signing out. Display names are self-reported.

Select **Invite a friend** and copy the personal link. Your friend opens it, creates an account or signs in, checks your name and username, then selects **Start chat**. You will both have the conversation. The ordinary site address opens registration without selecting a contact. You can also find accounts by exact username.

Links can be reused by anyone who receives them. Choose **Replace this link** to stop future use of an old link. Existing conversations remain. Chat options include blocking, media, stars, disappearing messages and experimental text encryption.

## Direct audio and video calls

Open **Call alerts** under the chat list on each device, enable notifications, then select **Send a test alert**. Keep the account signed in. On iPhone and iPad use iOS or iPadOS 16.4 or newer, add the site to the Home Screen, launch it from there, sign in and enable alerts. Allow notifications in system settings. This feature requires HTTPS or a trusted local development origin, service workers and Web Push. Sessions last seven days from login. Enable alerts again after signing in. The five most recently registered active devices can receive alerts.

Open a direct conversation, tap voice or video and allow microphone and camera access. The other person can tap a system notification and accept within about 55 seconds. Notifications do not answer calls or activate the microphone automatically. If the call is over, use Calls to return it. Browser force-stop, power management, blocked notifications, expired sessions and offline devices can prevent delivery. Closing the active call tab ends the call. This web app does not integrate with the native phone lock-screen dialer.

Under **Settings → Call connection**, Automatic tries WebRTC and then, when possible, switches to the HTTPS transport after about 12 seconds without a connection. Both browsers must support Web Crypto and AudioWorklet. Prefer compatibility mode forces that route when both sides support it. WebRTC only opts out. Direct calls use STUN and optionally TURN. Group video remains a WebRTC mesh without the new fallback.

Compatibility mode is experimental. It carries 16 kHz mono audio and low-resolution video at about three frames per second over authenticated HTTPS. It can add latency, consume data and exhaust hosting quotas. Each device generates an ephemeral P-256 key and uses Web Crypto AES-GCM for media packets. The signaling server supplies peer keys, without independent identity verification. The server buffers up to six encrypted packets per sender, returns only recent packets, clears the window on hangup and prunes stale packets during subsequent activity. Unexpected disconnects can leave ciphertext until cleanup. There is a two-hour limit for this transport. Do not use it for sensitive calls.

## Configuration and verification

The published site has a server-side Web Push key. For a separate deployment, generate a P-256 signing key using a trusted key-management tool and put its private JWK JSON in the secret CALL_VAPID_JWK. Never publish this value. Web Push sends a short-lived, empty wake-up request to supported providers. The service worker retrieves the current call through the signed-in session. The application server must be able to reach the push provider. An accepted test request does not prove that the OS displayed it.

To enable Cloudflare Realtime TURN, set TURN_KEY_ID and TURN_API_TOKEN as site secrets and redeploy. Use the TURN key ID and its corresponding secret token. No paid relay credentials are included. The server requests temporary ICE credentials for authorized contacts only. The HTTPS fallback works separately.

Run npm test in the root folder with Bash and Node.js 24. Run npm run qa:calls to start the loopback-only browser fixture, open http://127.0.0.1:3000 and select a test. It uses two temporary accounts and generates tones and moving patterns. Fixture scripts are excluded from the deployment. For physical verification, put one phone on mobile data and one on Wi-Fi, sign in to separate accounts, enable alerts and test them, close the recipient tab, call from the other device, open the alert and accept. Verify two-way speech, motion, mute, camera toggle and hangup in both directions. Repeat with the networks reversed. Compare Automatic and Prefer compatibility mode.

Browser checks in version 2.3 confirmed bidirectional generated audio and video packets in forced compatibility mode and after automatic recovery. Direct-only WebRTC did not connect in the test environment. Provider responses for Web Push and TURN were simulated for integration tests. Physical device delivery, separate carrier networks and production load remain unverified.

## Source layout

- The worker folder contains the account-based hosted API and worker/web contains its enhanced calling client and service worker. Database migrations for D1 are under drizzle. R2 stores uploaded files. The public build embeds the shared local/public client and disables sample accounts, local-only providers and pairing controls.
- The local folder contains the standalone Node.js and SQLite edition. It uses separate accounts and exact installation instructions in local/README.md. The invitation links, web call alerts and HTTPS fallback belong to the Worker edition. The standalone server retains its original foreground calling implementation. To run the standalone edition on Windows install Node.js 22.13 or newer, extract the entire ZIP, open local and double-click start-windows.bat. Run npm test in local.
- The scripts folder includes a memory-only development adapter and hosted API checks. To try the hosted flow locally with Node.js 24 and Bash, run npm run dev from the project root and visit http://127.0.0.1:3000 using two separate browser profiles. Restarting clears development data. Run npm run build followed by node scripts/check.mjs for integration checks.
- To deploy as a separate Site, replace the placeholder in .openai/hosting.json with your own project ID. Keep DB and BUCKET bindings and deploy the migrations with the Worker. This archive excludes live records, passwords, session cookies, project credentials and Git history.

## Limits

This is a prototype. The hosted 4.9 client uses the experimental encryption described above. Keep sensitive information out of the app. See local/README.md for the encryption limitations. Read receipts in groups indicate at least one other reader. Polling, basic rate limits, file storage and call signaling have not been load-tested. Review authentication, abuse controls, moderation, backups, file scanning, storage quotas and data retention before wider distribution. Public TURN relay infrastructure needs a separate provider account.

For the optional appearance test, install Playwright and its Chromium browser, start a fresh local server with PORT=3398 npm run dev, then run node scripts/check-theme.cjs from the project root in another terminal.
Restart the local test server with an empty database before running node scripts/check-individual.cjs for the three-account chat appearance test.

</details>
