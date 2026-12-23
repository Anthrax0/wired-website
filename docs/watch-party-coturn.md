# WIRED screen sharing — coturn setup (draft)

The relay must run on a public Linux host with persistent TCP and UDP sockets, a public IP, and a DNS hostname. GitHub Pages, Vercel web functions, and Supabase Edge Functions do not host this daemon. No new paid infrastructure has been authorized or provisioned.

## Host configuration

Install the supported, security-patched coturn package for the host OS. Configure a DNS-only record for the relay hostname and a valid certificate for that hostname. Use an IPv4-only first deployment unless IPv6 firewall and peer restrictions are also verified.

Example /etc/turnserver.conf (replace placeholders locally; never commit real credentials):

```ini
listening-port=3478
tls-listening-port=5349
listening-ip=PUBLIC_IP
relay-ip=PUBLIC_IP
realm=TURN_HOSTNAME
fingerprint
use-auth-secret
static-auth-secret=REPLACE_WITH_RANDOM_SECRET
cert=/path/to/fullchain.pem
pkey=/path/to/privkey.pem
min-port=49160
max-port=49359
no-cli
no-multicast-peers
no-tcp-relay
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=198.18.0.0-198.19.255.255
denied-peer-ip=240.0.0.0-255.255.255.255
user-quota=12
total-quota=100
max-bps=500000
bps-capacity=10000000
```

If the host uses NAT, use its actual private binding addresses and the coturn external-ip=PUBLIC/PRIVATE mapping instead. Restrict private/metadata/management networks at the firewall too; verify all relay peer restrictions including IPv6 before enabling public access. Allow inbound UDP/TCP 3478, TCP 5349 and UDP 49160–49359; restrict administrative access. Keep the secret and TLS private key readable only by the required service account. Do not use no-auth. Set resource limits and monitor egress/allocations. Example quotas are provisional, not capacity guarantees.

## Supabase

Generate a random secret of at least 32 bytes on the host (e.g. openssl rand -hex 32). Store the same value in coturn's local configuration and the Edge Function secret WIRED_TURN_SHARED_SECRET. Set WIRED_TURN_HOST to the DNS hostname, without scheme or port. Do not put either permanent secret or generated credentials in GitHub, browser storage or logs.

Deploy wired-turn with JWT verification enabled; the handler additionally calls Auth getUser and verifies that the caller owns an active connection in the requested livestream via chat_media_room. It issues time-limited HMAC credentials, with a stable five-minute issuance bucket, and no service key. Configure issuance rate limits and review relay quotas before production. Credentials are valid for about three hours and may be used until expiry even after leaving; quotas and monitoring are essential. Do not deploy the draft client until the relay is reachable and the endpoint has been tested. Screen mode currently requires valid relay credentials; existing YouTube, Hyperbeam, ordinary group voice and livestream peer configuration are unchanged.

## Release gate

- Verify unauthenticated / inactive connection / nonmember requests are rejected and configured active room requests return only temporary credentials.
- Check TLS validity, firewall, UDP/TCP connectivity, private-address deny rules, quotas, and credential expiry with coturn tools and logs.
- Force iceTransportPolicy: relay in an isolated two-browser test to prove relay connectivity, then test normal ICE on different Wi-Fi/cellular networks. Inspect selected candidate pair type using getStats.
- Test desktop screen capture and iPhone viewing; test iPhone capture only if supported.
- Verify navigation, capture cancellation, join/leave, room permissions, existing Watch Party modes, and video/audio behavior.
- Check actual bandwidth and concurrent viewer limits before public rollout.

References: https://github.com/coturn/coturn/blob/master/examples/etc/turnserver.conf and https://supabase.com/docs/guides/functions/auth-headers.

## Economy mode and optional Cloudflare provider

Capture requests max 1280x720 at 15 FPS. Sender limits target 750 kbps video and 48 kbps audio per viewer, with direct ICE candidates enabled. Browser support varies; verify actual outgoing stats on each supported browser. The application limits are not a financial cap.

Relay issuance is disabled by default. Coturn requires WIRED_TURN_ENABLED=true and its host and secret configuration. Cloudflare is an alternative provider, selected using WIRED_TURN_PROVIDER=cloudflare, with WIRED_CF_TURN_KEY_ID and WIRED_CF_TURN_KEY_SECRET stored only as server secrets. It additionally requires WIRED_CF_TURN_BUDGET_VERIFIED=true. Do not set this flag until a real independently verified spending safeguard is available and the owner approves activation. This flag is an operator gate, not an automatic budget limit. The provider's 1,000 GB monthly free tier is shared across Realtime; charges can accrue beyond it. Usage telemetry, server-side issuance quotas, monitoring, active credential revocation and an account-wide budget control remain release blockers. No provider credentials or paid resources are provisioned in this PR.

Reference: https://developers.cloudflare.com/realtime/turn/generate-credentials/ and https://developers.cloudflare.com/realtime/sfu/platform/pricing/.

## Staff usage dashboard and conservative issuance stop

The staff-only Screen Sharing Usage dialog under Community & Administration uses is_wired_staff on the server, not merely client-side visibility. Configure WIRED_CF_ACCOUNT_ID and WIRED_CF_ANALYTICS_TOKEN (Account Analytics read permission only). The usage query aggregates account TURN egress during the current UTC calendar month. At 800 decimal GB (or if the reading is missing, empty, invalid or unavailable), the endpoint refuses new Cloudflare credentials. The 200 GB buffer is provisional and deliberately below the advertised 1,000 GB free allowance. Empty results are not accepted as evidence of zero usage. The dashboard shows missing data rather than claiming zero. This policy does not revoke existing credentials and does not cover SFU/other shared usage, billing-cycle differences, analytics sampling or delays, or simultaneous issuance. It is not a hard spending cap. Keep the activation and verified-budget gates locked; verify account-wide hard controls, issuance quotas/revocation, analytics query compatibility and actual usage before any public rollout. Do not treat a successful source check as live validation. Cloudflare analytics: https://developers.cloudflare.com/realtime/turn/analytics/.

## Provider billing verification — 2026-12-23

Cloudflare's current Spend Management controls cover Workers and Durable Objects, not Realtime TURN. Account-wide budget alerts do not stop usage. Even supported product limits are not guaranteed maximum invoice amounts. Therefore the Cloudflare activation and budget-verification flags must remain disabled under WIRED's strict $0 authorization; do not set them based on alerts, estimates or a successful analytics query.

Cloudflare supports POST https://rtc.live.cloudflare.com/v1/turn/keys/{keyId}/credentials/{username}/revoke, authenticated with the corresponding TURN key secret. Success is HTTP 204. Implement durable server-side credential ownership records, authenticated revocation, rate limits and a retryable shutdown job before relying on this mechanism. Deleting a key does not guarantee an instantaneous cutoff. Cloudflare documents that billing stops on credential expiry, even though media may continue briefly before disconnection. These safeguards reduce risk but do not establish a hard zero-dollar cap. Prefer a direct-only pilot or a separately verified no-overage relay host if strict zero spending is required.

Sources: https://developers.cloudflare.com/billing/manage/spend-management/ ; https://developers.cloudflare.com/realtime/turn/generate-credentials/#revoke-credentials ; https://developers.cloudflare.com/realtime/turn/faq/ .
