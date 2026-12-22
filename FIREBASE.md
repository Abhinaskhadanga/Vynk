# Vynk message push

The Firebase project is vynk-7d16b on Spark. It has the Android registration in.connectchat.stable. Cloud Messaging HTTP v1 must be enabled. Keep Analytics and billing off.

## Sender authorization

1. In Google Cloud Console, select vynk-7d16b, then IAM & Admin → Service Accounts → Create service account. Set the service account ID to vynk-push. The email must match vynk-push@vynk-7d16b.iam.gserviceaccount.com.
2. Assign only Firebase Cloud Messaging API Admin (roles/firebasecloudmessaging.admin). Skip optional user access.
3. Open the account → Keys → Add key → Upload existing key. Select Vynk-FCM-public.crt from the release. This is the public X.509 certificate. Its SHA-256 fingerprint is A2:01:36:57:F1:47:43:82:18:FC:02:0A:9D:3D:24:93:1B:6D:FA:53:23:B5:3E:6E:EE:1B:76:E5:48:0E:5E:1E. Rotate before 22 December 2027.
4. The matching private key belongs only in the existing production Site secret FCM_SERVICE_ACCOUNT. Do not generate a Firebase Admin key, add private keys to a source archive or send them in chat.

## Android registration

The existing Site needs FCM_ANDROID_CLIENT set to the current_key from the matching Android client in google-services.json. Confirm the package and project first. This is a client identifier available to the signed-in Android app. Redeploy the Site after setting it. Never place a service account credential in that field.

The app requests its client configuration on opt-in. The first real test push includes a random registration challenge. Polling stops for messages on this session only after the challenge arrives. The server removes unregistered tokens. Signing out revokes the session. For a new project update the hard-coded project, sender, package and app ID in the Android source.

## Build and tests

Use the release build instructions in android/README.md. Python 3 downloads the Google and Android dependencies pinned in android/firebase.lock and verifies checksums. npm test includes a local Firebase HTTP mock, not a delivery test. No physical-device results are bundled.
