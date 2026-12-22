# Metered Open Relay setup

Use the [free provider setup](https://www.metered.ca/tools/openrelay/) to create a TURN app. Check the current free allowance and keep paid upgrades disabled. The account holder must complete signup. No provider key is included in the ZIP.

Version 4.9.2 supports two server configuration methods. The current deployment uses the provider-issued ICE pair directly. Store METERED_ICE_PAIR as a secret containing a JSON array of two strings, the ICE username followed by the ICE password from Show ICE Servers Array. The app returns these relay credentials only to rate-limited authenticated users with a qualifying direct conversation. Such users can reuse the pair until it is revoked. Monitor usage in Metered, rotate it if exposed or abused, and update the server secret whenever it changes. Redeploy after changes. Never include this secret in a build or a client configuration file.

For REST lookup instead, remove the pair and set both variables below. The static pair takes priority when configured.

- METERED_APP is the name before .metered.live, without a scheme, path or trailing dot.
- METERED_API_KEY is the TURN credentials API key, kept in the hosting secret editor. Do not paste it into chat, browser code or the Android package.

The server checks direct-contact access and rate limits before requesting relay credentials. The client receives the returned TURN username and password. An account holder may inspect and reuse those credentials while valid. Restrict the provider account, review quota and rotate exposed credentials. The relay operator can observe network addresses and traffic volume. A self-hosted configuration takes priority over Metered. Metered takes priority over Cloudflare.

## Verify

1. Sign in on both devices. Open Settings → Call connection → Check TURN on this network on each phone after creating a direct chat. This uses a relay credential request and sends a test packet between two local peers through the provider. It does not test the other phone, camera or microphone. Next select Test TURN only on both. This diagnostic mode disables media fallback. A configured indicator only checks server configuration.
2. Enable Call alerts and notifications on the receiving Android phone. Leave its ongoing listener running. Go Home, remove the activity from Recents and lock the screen. Do not force-stop the package.
3. Connect one phone to mobile data, with Wi-Fi disabled, and the other to Wi-Fi. Place a voice call. Check that the receiver rings, open the call, accept and verify two-way speech and the WebRTC · TURN relay label. Repeat for video with movement in both directions. Reverse the caller and repeat.
4. Restore Automatic on both phones. Keep the app open during an active call. If the provider is unavailable, Automatic can try the HTTPS compatibility transport.

## Local regression test

With Node 24, coturn, OpenSSL, Playwright and Chromium installed, run npm test then bash turn/cold.sh in the root. Set CHROME_BIN to the Chromium executable if needed. This creates a disposable database and a loopback-only relay on a test machine. It starts the receiver after the ringing endpoint reports the call and inspects inbound media and selected ICE candidates. It does not use the provider, real devices or separate networks. Never enable loopback relay permissions on a public machine.
