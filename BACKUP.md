# Backup and restore in ConnectChat Stable 3.9

## Moving from 3.6

1. Keep the original app installed and signed in. Do not clear its storage. It has no backup exporter and cannot be updated with the Stable signing key.
2. Install ConnectChat Stable 3.9 alongside the old app. If you have Stable 3.7 or 3.8, choose Update. Use your existing account and the same server. Do not register a new account.
3. Check ordinary messages and archived chats. Available messages, profile, groups, stars, pins, mute and archive choices come from the server. They do not depend on a backup file. Deleted or expired messages and unavailable files cannot be recovered.
4. In Settings → Backup & restore → Moving from 3.6, open Theme & wallpaper or Individual chats. Select your original photos again. To copy the old colours, take a screenshot of a 3.6 conversation. Tap Match colours from screenshot and select that screenshot. Tap a solid part of each bubble away from text, then Done and Save. The sampler processes the screenshot locally. Delete the screenshot securely when finished, especially if your gallery syncs to a cloud account.
5. Check your call connection preference, Android notifications, call alerts and experimental encryption preferences. The original Android app's encryption keys stay in the original app. Keep it for access to historical messages that the new app cannot decrypt. Switching to a new device cannot retroactively decrypt these messages.
6. Compare both apps before removing anything. Create a new backup in Stable after setup.

## Save a portable backup

Open Settings → Backup & restore → Create backup. Choose a separate password of at least 12 characters and repeat it. Keep this password safe. It cannot be reset. Choose whether to include readable chat history and supported photos, audio and videos. Tap Create encrypted file, select a private destination and wait for confirmation. Keep a copy outside the device, separate from the password. Review the saved and excluded counts. The 24 MiB cap is removed. Large backups still need free space for the file, temporary copies and local history. Keep the app open. Device memory, WebView storage quotas and the selected storage provider can limit file size. Individual upload limits remain unchanged. Use Stable 3.9 or newer to open the new format.

The .ccb file includes the current theme, default and individual chat styles including photos, call route and enabled per-chat encryption preferences. It does not contain account passwords, cookies, private keys, unsent drafts, Android permissions, call logs or statuses. Disappearing, deleted and unreadable encrypted messages are omitted. Readable encrypted text is included inside the password-protected archive. Documents are listed by name only. Some media formats may be unsupported on a receiving device.

## Restore safely

Use the same account on the same ConnectChat origin. Open Settings → Backup & restore → Restore from file. Pick the .ccb file, enter its password, review the date and counts and choose Restore now. Back up the receiving device first. Restoring replaces the theme, default style, matching individual overrides and call route. It enables saved encryption choices without turning off existing ones. Android permissions and background call alerts still need device consent.

If you already restored a backup on Stable 3.8, choose **Import 3.8 archive** on the same installation. Enter the old backup password, review the contents and select **Restore now**. This applies the saved settings too. Use **Restore from file** to import an original 3.8 file on any device using the same account and server.

Open a matching conversation from the completion screen or the normal chat list. Saved messages appear in time order alongside live messages. New replies go to the original conversation. The app does not send old messages back to anyone. A local copy cannot be edited or deleted on the server. Live records take priority, including deletion markers. Conversations you can no longer access are skipped. The app uses message IDs to avoid duplicates. Older 3.8 backups lack IDs, so matching relies on timestamps, sender direction and contents and may be imperfect.

Local history is encrypted in the app's browser storage with a device-local key stored alongside it. Once imported, messages are visible to someone using your signed-in app without the file password. They do not automatically sync to another device. Keep the original file. Clearing app data or uninstalling removes local copies. A settings-only restore leaves this history in place.

## Technical checks

Version 3.9 writes authenticated AES-256-GCM records with a fresh salt and nonce prefix per file and a counter per record. It derives the key with PBKDF2-HMAC-SHA256 and 600,000 iterations. Media is processed in 1 MiB pieces. The reader checks authentication, the final record and account identity before offering restore. The legacy reader supports 3.8 single-record backups.

Run npm test at the project root. With Playwright and Chromium installed, start PORT=3398 npm run dev and run node scripts/check-backup.cjs from the project root. Restart the server with an empty database before running node scripts/check-large.cjs. The browser tests simulate the Android document writer and check a real encrypted backup above 24 MiB. They do not operate a phone's native document picker.

For the compatibility test, restart the local server with a fresh database and set LEGACY_BACKUP_JS to the full path of local/public/backup.js from Stable 3.8 when running node scripts/check-backup.cjs. This checks both a 3.8 file and a simulated saved archive.
