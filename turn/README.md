# Self-hosted coturn for ConnectChat

The ZIP includes a relay configuration, an installer and a loopback integration test. No public TURN machine is bundled. Use a dedicated Debian 13 VM with a public IPv4 address. The ChatGPT Site serves the web app and issues time-limited credentials. A separate host handles TURN traffic.

## Provision the relay

1. Point an unproxied DNS A record such as turn.example.org at your VM. Obtain a valid TLS certificate for this name with your DNS or certificate provider. Use the full certificate chain and the matching unencrypted private key on the host. Do not put them in the app, Git, or chat.
2. Configure the VM firewall and cloud firewall to allow incoming UDP and TCP 3478, TCP 5349 and UDP 49160–49259. Allow outgoing UDP media. If the VM uses one-to-one NAT, forward these ports unchanged. Retain administrative access. Do not publish a TURN server without authentication.
3. Copy this folder onto the VM, enter the folder and run the following with your real host and IPv4. For NAT, add the VM interface's private IP after the public IP. The configuration generator validates addresses and generates a 32-byte secret in private/. Running it again reuses that secret.

```bash
sudo apt-get update
sudo apt-get install -y coturn openssl python3
bash configure.sh turn.example.org YOUR_PUBLIC_IPV4
sudo bash install.sh /path/to/fullchain.pem /path/to/privkey.pem
sudo systemctl status coturn
sudo journalctl -u coturn -n 40 --no-pager
```

The installer replaces /etc/turnserver.conf and restarts coturn. It backs up a previous configuration under /etc. It also copies certificate files to /etc/coturn/tls. Rerun it after certificate renewal. Use a maintenance window because restart interrupts active calls. Keep private/ outside source control and backups accessible to other users.

4. In the hosting project’s server-side environment, set TURN_HOST to the DNS name alone and TURN_SHARED_SECRET to the exact contents of private/TURN_SHARED_SECRET. Use a protected secret editor. Redeploy. Do not put the shared secret in the APK or frontend. The self-hosted configuration takes precedence over the optional Cloudflare TURN option.
5. Register two independent accounts, connect them by invite, and use **Settings → Call connection → WebRTC only** on both devices. Test with Wi-Fi on one device and mobile data on the other. The active call shows **WebRTC · TURN relay** only when WebRTC selects a relay candidate. A direct connection is normal when the networks permit one. **Compatibility mode** uses the separate HTTPS fallback and does not prove TURN is working. Restore Automatic after testing.

## Test and operate

Run the following on an isolated Linux development machine with coturn, Node.js 24, OpenSSL, Bash and coreutils. Start from the ZIP root. The script starts a temporary loopback relay on ports 3478 and 5349. It uses disposable credentials issued by the built Worker, two relay clients, and a short-lived self-signed test certificate. Never install this loopback configuration on a public server. Do not run it against ports already in use.

```bash
npm run build
bash turn/test-local.sh
```

The production template limits allocations, bandwidth per session and destination addresses. Review additional internal networks, provider-specific service addresses and IPv6 rules for your VM. Monitor bandwidth, authentication failures, available relay ports and usage charges. The public chat app allows registration, so setting a provider budget is important. Temporary credentials last two hours. If the secret leaks, generate a new secret and coordinate rotation on both sides.

References include [coturn configuration](https://github.com/coturn/coturn/blob/master/examples/etc/turnserver.conf) and [coturn server manual](https://github.com/coturn/coturn/blob/master/README.turnserver).

For a second local topology, run `ECHO_TEST=1 INTERVAL_MS=20 bash turn/test-local.sh`. This starts a separate UDP echo peer at 127.0.0.3, the TURN server at 127.0.0.1 and clients on 127.0.0.2. All addresses are on one loopback network. The ordinary test uses paired TURN clients with a 100 ms packet interval.

During development the paired test at a shorter 20 ms interval dropped two TLS packets in a 40-packet run. The paired 100 ms run and the separate echo peer 20 ms run each delivered 40 of 40 messages per transport. This is a functional test, not a throughput or carrier-network guarantee.
