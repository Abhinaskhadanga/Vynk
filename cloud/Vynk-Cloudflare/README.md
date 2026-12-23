# Vynk 5.20.0 for Cloudflare

Open [Vynk](https://vynk.abhinas-apps.workers.dev/) and select **Create account**. Choose a display name, username, and password. Use **New chat** to find someone by exact username or to share an invite link. Only share an invite with people you trust.

This is a fresh installation of the web app. Its database started empty. Your account, chat history, and device keys from another Vynk server are separate. Make an encrypted backup in Vynk before clearing your browser data or changing devices. Treat the chat prototype as unaudited and avoid using it for sensitive conversations.

## Phone access

On Android 8 and later, use **Download APK** on the website or in Settings. The Android app checks the same server for updates. On iPhone, open the link in Safari and choose **Share** then **Add to Home Screen**. See the top-level README for the Android update workflow.

## What this folder contains

| Component | Purpose |
| --- | --- |
| Worker `vynk` | Web pages and chat API on the account subdomain `abhinas-apps` |
| D1 `vynk-db` | Accounts, sessions, messages, and related records. The binding is `DB`. |
| Workers KV `vynk-media` | Uploads behind authenticated app routes. The binding is `MEDIA`. |
| Workers Static Assets | Hashed JS and CSS, icons, audio, and the signed Android release. The binding is `ASSETS`. |
| `wrangler.jsonc` | Configuration for updating the live Worker and its existing storage |
| `wrangler.local.json` | Separate local testing configuration with placeholder IDs |
| `drizzle/` | Ordered database migrations |
| `local/public/` and `worker/web/` | Browser source and web assets |
| `worker/index.js` and `worker/media.js` | Server and media storage adapter |

The archive includes the deployed web source and dependency lockfile. It excludes account credentials, local test data, live database contents, uploaded files, and private signing files. The sibling Android folder contains native app sources.

## Updating the existing site from Windows

No installation is required to use the website. For future changes, extract this ZIP and open PowerShell in the folder containing `package.json`. Use Node.js 22.13 or later, preferably a current LTS release.

Install the pinned tools and run checks locally.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run preview
```

The preview command checks packaging without publishing. For a local development server, run `npm.cmd run dev`. Open the localhost address it prints. Stop it with Ctrl+C. Local accounts and messages stay on that computer.

To publish changes to Vynk, sign in to the Cloudflare account with the **abhinas-apps** Workers subdomain. Verify the account before deploying.

```powershell
npx.cmd wrangler login
npx.cmd wrangler whoami
npx.cmd wrangler deploy --config wrangler.jsonc
```

This command publishes the tested build. Run the tests again first if anything changed. Routine APK releases need no database migration. Keep the existing database and KV identifiers to retain the live data. Use new numbered migrations for schema changes. Back up live data before changing the schema. Do not create another Worker or database when updating this installation.

## Optional features and capacity

Username and password registration work without Google. No Google client, Firebase credentials, web push keys, or external TURN relay credentials were added. Voice and video depend on device permissions and the networks involved. A real cross-network call was not tested. Configure any provider secrets only in Cloudflare's Worker settings.

This setup uses Workers KV to avoid requiring an R2 subscription. Separate locations may see newly uploaded media at different times. The app polls the server while connected. Check Workers, D1, and KV usage before inviting a large group.

- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
- [KV limits](https://developers.cloudflare.com/kv/platform/limits/)
- [KV consistency](https://developers.cloudflare.com/kv/concepts/how-kv-works/)
