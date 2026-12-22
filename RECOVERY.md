# ConnectChat Stable 5.6.3 · Account recovery

Install as an update to Stable. Keep your existing app data. While signed in, open Settings → Account recovery. Save ten emergency codes somewhere private and separate from the phone. Set up another method too. No paid account recovery service, Google OAuth ID or email provider is required.

## Direct sign-in

On Android or the website, select **Sign in** and tap **Fingerprint or face unlock**. The prompt uses the device enrolled in **Settings → Account recovery → Set up fingerprint or face unlock**. Existing 4.2 enrollments can be used on the same installation. Android chooses a supported strong biometric. The browser may allow device PIN verification. Successful direct sign-in leaves the password unchanged. Cancel or choose **Use password** to return to normal sign-in.

## Recovery methods

From **Forgot username or password?** verify yourself using one of the five options. Check the username shown before signing in. You can keep your current password or set a new one within three minutes of verification. A reset signs out prior sessions. Review your enrolled methods and remove any you no longer control. Settings also lists sessions and can sign out other sessions.

| Option | How it works |
| --- | --- |
| Emergency code | Each of the ten codes works once. Verification immediately consumes a code. Generating a new set replaces unused codes. |
| Device PIN | Six digits plus a secret in this installation. Five wrong guesses lock it until re-enrolled. Only the most recent PIN device works. Clearing storage removes the local secret. |
| Fingerprint or face | Android 9 or later with a supported strong biometric and screen lock. Browser device unlock can use a device PIN according to OS policy. Re-enroll after changing biometric settings if needed. |
| Passkey | In Settings → Account recovery, choose Set up a passkey and confirm the current password. On a compatible phone, Android handles the prompt in ConnectChat. Use Sign in with a passkey for direct login or Forgot username or password? for recovery. |
| QR approval | On the locked-out device show the QR. On an already signed-in device open Settings → Account recovery → Approve another device. Scan if supported or enter the 12 digits. Match the number and approve within two minutes. Never approve another person's request. |

Without an existing session or previously enrolled method, a username alone cannot prove ownership. Resetting a password preserves account IDs, memberships and stored messages. Local backups, encryption keys and wallpapers remain on their original device. Recovery does not recreate erased data or decrypt inaccessible messages.

## Verification

Run npm test with Node 24. scripts/check-recovery.mjs exercises the Worker against a disposable database, including signed test assertions, PIN lockout, one-time use, QR approval, session revocation and message continuity. Hardware biometrics and passkey providers require a compatible device. Check enrollment and recovery before relying on either. Keep emergency codes available.

## Check your phone while signed in

1. Update Android System WebView and enable a passkey provider. Keep one emergency code somewhere private.
2. In Settings → Account recovery, register a passkey. Tap Test passkey and confirm with the system prompt. A successful check leaves your existing session unchanged.
3. Set up fingerprint or face unlock on the same device. Tap Test device unlock. Use a fingerprint for one check and face for another if Android offers both. Android selects eligible strong sensors. A convenience face unlock or passkey screen-lock PIN does not establish that the face sensor passed this test.
4. Cancel a prompt and check that no success is shown. Once the checks pass, sign out and select Sign in with a passkey. If the system cannot provide a passkey, select Use another method.

The signed app checks WebView support for in-app WebAuthn and uses the system credential provider. Devices without this feature can still use the other supported recovery methods. Test passkey and Test device unlock use short-lived, single-use challenges bound to the current account. A test cannot create a login or a password reset grant.

For the optional browser regression test, use Playwright with a current Chromium build and run node scripts/check-passkey-ui.cjs. Set CHROMIUM_PATH to a custom executable if needed. Set TEST_APK to the signed APK path to load its bundled interface instead of the regular website. This uses a virtual authenticator with local test data. It does not exercise the Android operating system or physical biometric sensors.

Run node scripts/check-biometric-ui.cjs with the same environment to test the login button using a virtual platform authenticator. When TEST_APK is set this test simulates the Android prompt with a disposable signing key and exercises missing enrollment, cancellation, invalid proof and successful login using the packaged interface.

## App Lock

In Settings → App Lock, select **Turn on App Lock** and verify once. Choose **Lock now** to test. Cancelling an unlock keeps the cover in place. Verify again to turn the lock off. The feature is optional and local to each installation. Notification previews and ongoing calls are unchanged.

### Android

Use Stable 4.4 or newer and enroll a strong biometric in Android settings first. Android 9 or later is required. Android selects the available fingerprint or qualifying face sensor. The app cannot enable a face sensor that Android excludes from strong authentication. Unlock runs locally before showing the app on launch and on return, including after leaving to pick a file. Screenshots are blocked while enabled. If you remove all biometrics, enroll a strong biometric again in Android settings. The lock stays active across sign-out. Account credentials and recovery options remain separate.

### Website

Browser App Lock uses the registered platform credential. If needed, confirm your account password to register one for sign-in and unlocking. If an older credential belongs to a different account, register a new one in Account recovery first. The device may allow its screen PIN. Verification requires connectivity. Sign out instead to end the session and return to login. Clearing browser storage removes this local privacy screen. It does not encrypt browser data or protect against someone with browser administration tools.

### Checks

Run npm run build, then node scripts/check-lock-ui.cjs with Playwright and Chromium installed. Set CHROMIUM_PATH if necessary. Set TEST_APK to the built APK to check the bundled controls with a simulated bridge. Compile LockState.java together with android/tests/LockStateTest.java and run in.connectchat.stable.LockStateTest with Java assertions enabled.

On a physical phone, install the update over Stable 4.3, enable App Lock, press Home, and reopen. Cancel and confirm that chats remain hidden. Retry and unlock, then close from Recents and reopen. Check the Recents preview, incoming calls, photo picker return, and opening via an invite. Verify that turning off App Lock requires authentication. Repeat with each supported biometric. These are manual checks.
