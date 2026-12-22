# Vynk 5.20.0 for Android

## Vynk 5.20.0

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

Read [the update guide](../UPDATES.md) before installation.

The signed Stable APK targets Android 15 and supports Android 8.0 or later with an up-to-date Android System WebView. The native login and registration forms use HTTPS. The signed-in interface is bundled in the APK and accesses the same public API over HTTPS. Rebuild for web interface changes. Use Open in browser if WebView fails. Chrome requires a separate sign-in and its own alert settings. Accounts and chats are shared with the site. Android keeps a separate login session from Chrome.

## Quick check

1. Install the APK on each Android device. Use a trusted file source and verify the checksum supplied in the release notes. This APK is distributed outside the Play Store.
2. Sign in with separate accounts. Tap **Invite a friend** on one device. On the other, tap **Open invite** at the top and paste the complete invitation, including the part after #. Accept the chat. If the browser opens a shared link on its own, use the in-app paste option.
3. On each phone turn on **Call alerts** in the Android header, consent to the background listener and allow notifications. Keep the ongoing listener notification. The menu’s **Test ringtone** plays an eight-second local notification. It checks Android sound settings only.
4. Leave the receiving app using Home or swipe it from Recents. Check the listener notification is still present. Call from the other account. Tap **Open call** on the notification and accept in ConnectChat. The first call requests microphone access and video calls request camera access. **Decline** sends a rejection without activating either sensor.
5. For a network check, put one phone on mobile data with Wi-Fi off. Use Wi-Fi on the other. Check speech and moving video both ways, mute, camera toggle and hangup. Reverse the caller and repeat with the receiver locked. Note the connection label in each call. Test again after a few minutes of sleep.

## How it works and limits

The app uses WebView for messaging and call media. A user-started Android foreground service uses the signed-in cookie to check the same-origin ringing endpoint approximately every five seconds while the app is in the background or locked, with another check when the default network becomes available. Its notification can stop the service. It does not record audio or video while waiting. It requires an internet connection, a current session and permission to show notifications. It does not use Firebase Cloud Messaging or Android Telecom. It cannot guarantee ringing after Android terminates the service, on a force-stopped phone, during deep sleep or without network coverage. Reopen the app after reboot. Check the notification again after signing back in. Leaving an active media call can interrupt the camera or microphone. Keep the call screen open while talking.

Polling consumes battery, mobile data and server requests. Android, vendor battery settings, silent mode or Do Not Disturb can delay or silence alerts. Check the Incoming calls notification channel under the Android menu’s Notification settings. This test package is not a reviewed Play Store release. The app does not bypass the lock screen. The default browser client uses Web Push separately.

## Build

Use Node.js 24, Bash, JDK 17 or 21, Android SDK Platform 35, Build Tools 35.0.0, sha256sum and zip. Set ANDROID_HOME and the signing file paths described in ../UPDATES.md. The output is android/out/Vynk-5.8.0.apk. No signing secrets are included.

The WebView uses the existing public ConnectChat site. Changing the origin separates web storage and session cookies. No server deployment is required for this release.

## Direct passkeys in 4.2

The build uses AndroidX WebKit 1.14.0 (Apache 2.0, see QR-LICENSE.txt for license terms). Install curl and unzip, or set WEBKIT_AAR to an existing copy of the exact AAR. The build verifies its pinned SHA-256 before extracting classes. The app checks WEB_AUTHENTICATION support in the installed WebView and explicitly enables WEB_AUTHENTICATION_SUPPORT_FOR_APP. Android handles credential selection. The recovery code never sends passkeys to a browser.

Keep the production HTTPS origin, package, signing fingerprint, server allowlist and asset_statements in sync. Verify /.well-known/assetlinks.json is reachable without a redirect and declares the correct signing certificate. Use a compatible Android device with a current WebView and passkey provider. See RECOVERY.md for on-device checks.

## App Lock in 4.4

See [App Lock](../RECOVERY.md#app-lock) for setup, limitations and device testing.

## Stable 4.6 call verification

The toolbar menu opens **Incoming call sound and alerts** directly. Set this channel to allow sound and check the ongoing call listener. A local test tone verifies the notification channel only. Switching to a new default network triggers a fresh call check. The listener remains active behind App Lock until the app can show the call. The notification opens the app for confirmation. It never answers automatically.

For a physical check use two signed-in phones and a direct chat. Connect one to Wi-Fi and use cellular data with Wi-Fi disabled on the other. Use Automatic on both. Try each direction for voice and video with the receiving phone on Home, swiped from Recents and screen locked. Confirm ring delay, unlock and acceptance, sound both ways, moving video both ways, decline, hangup and notification removal. Repeat after changing networks. After a force-stop or reboot reopen the app first. Physical-device checks are outstanding.

The isolated browser harness uses synthetic audio and video. With Node 24, Playwright and Chromium, start the loopback fixture using `PORT=3286 npm run qa:calls`. In another terminal run `BLOCK_RTC=1 DROP_HINT=1 node scripts/qa/cold.cjs` to require automatic HTTPS fallback without a switch message. Set CHROME_BIN for a custom Chromium executable. Set TEST_APK to the APK path to substitute its call, audio, app and UI scripts. The full route suite needs a local coturn test instance with matching QA_TURN_SECRET and loopback-only access. Never enable loopback peers on a public relay.

## Two-phone notification check for 5.8.0

With two authorized physical Android phones on USB, use separate ConnectChat accounts and a direct chat. Keep one phone on Wi-Fi and the other on cellular data. Enable Call alerts, check the listener notification and use Test ringtone. Swipe the receiving app away from Recents, lock the screen and let it sleep. Do not force-stop the app.

From the source root with Android platform tools on PATH, run `adb devices` to identify the receiving phone locally, then run `python3 android/check-ringing.py --receiver SERIAL --strict`. Replace SERIAL with its device identifier. Do not share device identifiers or notification dumps. Place the call when prompted. Strict mode checks default network types at the beginning and at notification detection. It also checks for a sleeping receiver without a ConnectChat activity before dialing. Some manufacturers restrict or format these reports differently. If strict mode cannot verify the conditions, record the check as inconclusive.

Separately confirm audible ringing, unlock and accept, speak both ways and check moving video for at least one minute. Hang up and confirm the alert disappears. Check decline and caller cancellation as well. Repeat for voice and video in both directions. A notification alone cannot verify call quality. The observer reads system reports locally without saving them. The command `python3 android/tests/test_observer.py` checks synthetic parser examples only.


When testing without USB, open Call alerts on the receiver after the call. The listener reports how long ago it posted a voice or video notification during its current run. Confirm sound on the phone itself. Confirm audio by speaking a different phrase in each direction. For video, have each person show a different number of fingers. Repeat with networks reversed. The notification report alone cannot prove media delivery or that the device was asleep.
