# ConnectChat Stable 4.0 · Optional Google sign-in

The site and APK use one Google Identity Services web client. The app opens the system browser for Google authentication. This configuration requires no paid authentication service, Google Cloud billing, SMS, email sender or client secret. Normal hosting limits still apply. Google controls eligibility and authorized origins. Stop if asked to add a payment method or buy a domain.

## Set up the free web client

1. Open https://console.cloud.google.com/auth/clients and select or create a project named ConnectChat. Skip paid trials.
2. If prompted, open Google Auth Platform → Get started. Supply the app name ConnectChat, your support and contact email and the External audience for friends outside your organization. Review Google's terms yourself. Use basic identity scopes only. Add test accounts if required during testing.
3. Under Clients choose Create client → Web application. Name it ConnectChat Web.
4. Set Authorized JavaScript origins to the exact hosted origin on the next line. Omit the trailing slash, path and query.

   https://connectchat-akh-7ed05.prajwal-9637.chatgpt.site

5. Leave Authorized redirect URIs empty for the JavaScript callback flow. Copy only the public Client ID ending in .apps.googleusercontent.com. Never send the secret, password or a downloaded credentials file.
6. Set GOOGLE_CLIENT_ID in the site's server environment and deploy this worker with migration 0009_google.sql on the same project. Preserve existing database and storage bindings. The Google option stays hidden when the configuration is absent. Use the same ID for the Android flow. Check Google's requirements before making access public.

## Use and test

Sign in normally and open Settings → Google sign-in → Link Google account. Choose your own Google account and confirm its displayed email with your current ConnectChat password. In Android, copy the short-lived link code from the browser into the app first. Never share a sign-in or link code. Sign out, then choose Sign in with Google. On Android return the new code to the app within two minutes. Confirm your username and chats. You can unlink from Settings with your ConnectChat password. This stops future Google logins, leaving existing sessions unchanged.

Users who already lost their credentials before linking need a separate way to establish ownership. Signing in with Google does not reset passwords, restore local-only files or create new accounts. The server stores the Google subject identifier and email privately. Login uses the Google subject, not a typed email. Google handles Google credentials.

Run npm test for simulated Google verification and account checks. Test real Google accounts on the configured host before rollout. Google setup guide https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid
