# Vynk Cloud 5.20.5

## Automatic deployment

Push changes under `cloud/` to `main` to deploy the `vynk` Worker. Cloudflare Workers Builds watches `cloud/*` and runs `npm test` from `cloud/Vynk-Cloudflare`. After the tests pass, it runs `npx wrangler deploy --config wrangler.jsonc --keep-vars`. Preview builds are disabled.

Apply required database migrations separately. Android source edits trigger the Worker build, but the build serves the signed APK in `Vynk-Cloudflare/release/`. To publish a new Android version, commit the signed APK and its matching `android.json` together. Keep signing keys and passwords outside Git. The manual deployment instructions below are a fallback.

[Website](https://vynk.abhinas-apps.workers.dev/) · [Latest Android APK](https://vynk.abhinas-apps.workers.dev/download/Vynk-Cloud.apk) · [Release feed](https://vynk.abhinas-apps.workers.dev/android-release.json)

## Test the update from 5.20.4

Tap a shared web address to open it outside Vynk. In **Settings → Data/Media**, choose **Standard** for smaller photos or **HD** for originals up to 10 MB. You can change the setting for one photo before sending. HD originals may include location metadata.

Calls can renegotiate after a network change. The camera adapts to the connection and device, with a maximum target of 60 FPS. If playback pauses, tap **Play audio**. For a call test, update both phones and choose **Automatic**.

Leave Vynk Cloud 5.20.4 installed. Connect to unmetered Wi-Fi, fully close the app, and open it again. Wait for **Install downloaded Vynk 5.20.5**. Tap the banner, choose **Install**, and follow the Android prompts. If the app was already running, use **More options → Check for updates** to request a check immediately. After installing, open **More options → About Vynk Cloud** to confirm version 5.20.5.

## Install from the website

Use **Download APK** on the website, under Settings, or on the About page. Open the file on Android 8 or later and choose **Update** if an earlier Vynk Cloud version is installed. Keep the app installed to retain its data. The older Vynk app with a different package name is a separate installation. If you need to move chats between installations, back them up first.

Open 5.20.5 once. It checks for higher version codes at launch and periodically while open. Android also schedules background checks roughly every six hours on unmetered networks and may delay them. New versions download automatically on unmetered connections. For mobile data, choose **Check for updates** and confirm the download. Tap the in-app update banner when you are ready. Android may ask you to allow installs from Vynk Cloud. Review the system installation prompt before confirming.

Vynk Cloud validates the download size, SHA-256, package name, version and signing certificate. A background check never opens the installer. The app rechecks release metadata before handing the signed APK to Android.

## Maintain the project

The Worker serves Vynk web 5.20.0 with the new download controls. Vynk Cloud 5.20.5 uses package `in.vynk.cloud` and version code 705. The website and the app share the same Cloudflare server. The web deployment includes a signed public APK and a release manifest. Only the current APK is copied into the site at build time.

For website-only changes, follow [the Cloudflare instructions](Vynk-Cloudflare/README.md). This bundle excludes all private signing material, Cloudflare credentials, live data, SDKs and installed dependencies. Keep the original signing files private and backed up separately.

## Publish a new Android version

Use Bash on Linux or WSL with a JDK 21 installation, Node.js 22.13 or newer, zip, unzip, Android SDK Platform 35 and Build Tools 35.0.0. Set `ANDROID_HOME` to the Linux SDK folder. Start in the directory containing this README.

1. Change the native or web code. Increase **both** version fields in `android-work/android/AndroidManifest.xml`. For example, use 5.20.6 and 706 for the next release. Keep the package name, server address and release signing identity.
2. Set the two environment variables below to absolute paths for your existing private files. Keep the files outside the project. Run the build, signing and test commands.

```bash
export VYNK_KEY="$HOME/vynk-private/Vynk-Cloud-Release.p12"
export VYNK_PASSWORD_FILE="$HOME/vynk-private/Vynk-Cloud-Key-Password.txt"
(cd Vynk-Cloudflare && npm ci)
bash android-work/build-cloud.sh
bash android-work/sign-cloud.sh
bash android-work/check-cloud.sh
cd Vynk-Cloudflare
npm test
npm run preview
```

The signing script checks the certificate against `android/signer.sha256` and writes the APK and metadata under `Vynk-Cloudflare/release`. It refuses to publish different bytes under an existing release number. Use a fresh version for each release. Keep the current release folder present when building. Preview runs a dry deployment.

3. Test the signed upgrade on a phone. After the tests pass, use the same Cloudflare account that owns the **abhinas-apps** subdomain. In the Cloudflare directory run the following commands.

```bash
npx wrangler login
npx wrangler whoami
npx wrangler deploy --config wrangler.jsonc
```

4. Check the public release feed and download the APK from the website. Confirm its SHA-256 matches the feed. On a phone with the prior updater-enabled release, choose **Check for updates** and verify the install prompt. Keep the previous APK for your records. Never upload the signing key or password to the website.
