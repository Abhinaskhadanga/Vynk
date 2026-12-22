# Vynk 5.20.0 performance checks

These are local Chromium measurements using synthetic accounts and media, with software rendering and variable host CPU capacity. The test environment provided no connected phones or 120 Hz display. The figures do not predict performance on an Android device. Full samples are in measurements.json.

## Startup and chat navigation

Times are in milliseconds. Cold is the median of two new-context web navigations to DOMContentLoaded on the sign-in screen, excluding browser process launch. List is the time from navigation to the first animation callback that sees a populated chat list. Open and reopen are measured from selecting the row to observing readable message content. The last three columns show medians of six trials with one encrypted self-chat, three per context. The mobile profile adds 120 ms latency and limits downloads to 8 Mbps. The Wi-Fi profile uses 20 ms and 40 Mbps. Upload bandwidth is half the download bandwidth. The local HTTP server uses no compression.

| Profile | Version | Cold | Cached list | Open | Reopen |
| --- | --- | ---: | ---: | ---: | ---: |
| Wi-Fi | 5.19.0 | 1699 | 710 | 146 | 102.5 |
| Wi-Fi | 5.20.0 | 954 | 482.5 | 63 | 29 |
| Mobile | 5.19.0 | 949.5 | 609.5 | 286 | 218 |
| Mobile | 5.20.0 | 1623 | 888 | 123 | 23 |

The new test also holds the first state response indefinitely, checks that saved text appears with sending unavailable, releases the response, then verifies isolation after logout. Web shell JavaScript and CSS dropped from 463,013 to 388,308 uncompressed bytes. The web page still needs navigation and assets. Android ships assets inside the APK. An occasional slow navigation remains possible.

## Two-session fallback video

Two Chromium contexts captured synthetic video. Both used the app's encrypted HTTPS fallback protocol on the local test server, without a physical camera, public TURN path or direct peer connection. The test applied the indicated delay and serialization budget to media exchanges, using the Wi-Fi profile first, followed by mobile. Results depend on CPU contention and adaptation carried over from the first window. Differences between profiles do not establish that one network type is faster.

The minimum, mean and maximum count the app's received frame callbacks in eight one-second bins per receiver. Shortfall compares the two local preview frame counters with the two received frame counts. It includes capture pacing, skipped encodes, buffering and transport effects. It cannot isolate packet loss or hardware compositor drops. Exchange measures media request round trips and excludes camera-to-display processing.

| Profile | Version | Camera setting | Min / mean / max FPS | Frame shortfall | Exchange median / p95 |
| --- | --- | ---: | ---: | ---: | ---: |
| Wi-Fi | 5.19.0 | 30 | 0 / 1.69 / 4 | 77.5% | 329 / 1061 ms |
| Wi-Fi | 5.20.0 | 60 | 1 / 3.50 / 7 | 59.7% | 488 / 953 ms |
| Mobile | 5.19.0 | 30 | 1 / 2.44 / 5 | 81.2% | 347 / 789 ms |
| Mobile | 5.20.0 | 60 | 2 / 15.12 / 34 | 41.7% | 306 / 761 ms |

The fallback could not sustain 30–60 frames per second. In the Wi-Fi run median exchange delay increased even as the mean number of received frames rose. Direct WebRTC and handsets on different physical networks still need field measurements.

## Interface and upgrade

The animation test scrubs the actual spring transform in increments of 1/120 second and checks that it settles correctly. The browser test uses synthetic accounts and disables GPU acceleration. To check the refresh rate on the device, use the built-in display test.

The release signing checks matched the Stable package and signing certificate on 5.19.0 and 5.20.0, increasing version code 690 to 700. The upgrade simulation used a persistent browser profile and both APKs' actual assets. It verified device identity, an encrypted message, photo wallpaper, dimming, theme, bubble colour, call route and encrypted backup comparison. It did not run an Android package installation.

Two browser sessions exchanged audio and synthetic shared frames during voice and video calls through the encrypted fallback. Checks covered cancellation, receiver acknowledgement, expand/restore, rotation, stream recovery, stopping, microphone continuity and hang-up. Four confirmed screen-share round trips ranged from 905 to 2,174 ms during a concurrent test. This is round-trip acknowledgement delay on a shared CPU, not a one-way delay on phones. Native Android screen capture and different real networks were unavailable.

All 38 synthetic animation samples were distinct, and the transform returned to its resting position. Across five headless tab switches, 65 measured frame intervals had a median of 16.7 ms and a 95th percentile of 83.3 ms. Eight took over 50 ms. In a separate three-second callback test inside the settings dialog, the headless browser reported 10 frames per second. Neither measurement verifies a hardware refresh rate. The 120 Hz check evaluates interpolation only.

The first chat list reached the 300–500 ms goal at the Wi-Fi median. The mobile median missed it and was slower than in 5.19.0, as was cold mobile navigation. Open and reopen times improved on both profiles, with occasional slower trials. In measurements.json, preview records whether the temporary read-only UI was still visible when the harness collected the result. The separate held-response test confirms the ability to read cached content without a completed state request.

## Reproducing these checks

Use a recent Node installation with the built-in SQLite module and Playwright with Chromium. Set CHROMIUM_PATH to the Chromium executable. The minifier used for the release is esbuild 0.25.11. Set ESBUILD to its executable path before building. Without it the development build uses the readable sources.

```sh
npm test
CACHE_CHECK=1 node scripts/bench-start.cjs
bash scripts/bench-local.sh
node scripts/check-glass.cjs
ANDROID_UPDATE_TEST=1 node scripts/check-update.mjs
PREVIOUS_APK=/path/to/Vynk-5.19.0.apk TEST_APK=release/Vynk-5.20.0.apk node scripts/check-link.cjs
```

For the earlier client, run the same startup script with the earlier built server module as its first argument, without CACHE_CHECK. Run the call harness with SERVER pointing at a copy of scripts/dev.mjs importing the earlier compiled worker. Only compare isolated runs. The server uses a fresh, in-memory database and synthetic users.

## Physical checks still needed

On two phones with backups, install the signed release over 5.19.0 without clearing storage. Verify an old message, custom wallpaper, identity and theme. On a 120 Hz device, select the highest refresh rate in system settings, turn off battery saver for this check, then run Settings → Call connection → Check animation speed. Repeat when warm.

Use separate accounts, one phone on mobile data and the other on Wi-Fi. With Automatic selected, note the route, incoming resolution and frame rate during a voice and video call. Share a clock in each direction. Confirm that expanding, rotating, stopping and restarting the share keep the microphone live and the camera returns after stopping. Repeat on the HTTPS route. Test with a locked receiver separately. Use a clock or non-sensitive test content only.
