# Vynk and WhatsApp feature comparison

## Vynk 5.20.0

Install the signed APK over 5.19.0 Stable. Keep the encrypted backup and leave app data in place. The Android package, signing certificate, web origin, device identities, wallpaper database and backup format stay the same.

See PERFORMANCE.md for the browser measurements and physical device checks.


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


This review focuses on everyday messaging in the Vynk 5.9.3 source. It does not certify feature parity.

| Capability | Vynk 5.9.3 | Vynk 5.15.1 |
| --- | --- | --- |
| AI device check | No | Synthetic photo and four reply samples, no sign-in required |
| Multiple accounts | No switcher | Two signed in, one active |
| Photo editing | Basic effects | Guided background tools and local generative object removal |
| Smart replies | No | Local nearest-neighbour ranking in three languages |
| Transfer chats | Standalone tools | Device code or encrypted file with sharing |
| Emoji suggestions | No | Local previews with editable sticker text |
| Manage storage | No | Per-chat selection and removal of restored device media |
| Text stickers | No | Create, save locally and send |
| Group tags | No | Self-selected per group |
| Group events | No | Invitations and calendar reminders |
| Review or discard voice recordings | Available | Retained |
| Pause and resume while recording | Missing | Muted input and paused timer |
| Voice waveform | Missing | Recording meter and seekable playback waveform |
| Faster listening | Browser-dependent controls | 1×, 1.5× and 2× with locally saved preference |
| Resume listening | No explicit position tracking | Last 100 paused positions during the session |
| Listen once | Available | Separate from ordinary audio controls and position tracking |
| Message reactions | Message menu | Double-tap, double-click or menu, with recent emoji first |
| Floating playback across chats | Missing | Mini-player for ordinary, non-expiring audio |
| Selfie sticker creation and camera effects | Missing | Four sticker shapes and five still-image effects |

## Scope and tests

Playback waveforms use the complete locally decoded audio. The camera editor processes still images and does not filter video calls. Quick reactions skip interactive controls, deleted messages, local imports and one-time content. Testing uses simulated mobile input and generated audio. Physical Android microphone quality and gesture behavior still need hardware confirmation.

## Official feature references

- [WhatsApp voice messages](https://about.fb.com/news/2022/03/new-voice-message-features-on-whatsapp/)
- [WhatsApp reactions and camera tools](https://about.fb.com/news/2025/01/introducing-fun-new-ways-to-chat-on-whatsapp/)

Comparison source for 5.13.0 — [WhatsApp feature announcement](https://about.fb.com/news/2026/03/whatsapp-new-features-simplify-storage-switch-accounts/). See the 5.14.0 notes for later additions.
