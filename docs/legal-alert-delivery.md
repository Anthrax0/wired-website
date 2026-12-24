# Legal alert delivery release requirements

The database outbox in docs/legal-alerts-release.sql queues an alert in the same transaction as each incoming request. No email provider is configured. The recipient will be WIREDAdministration@gmail.com.

## Mail worker contract
- Run a trusted server-only worker at least every minute; authorize scheduling and keep credentials out of browser code.
- Claim a bounded leased batch using wired_legal_alert_claim(). For each job send a generic message to the fixed administration inbox. Priority requests: subject "WIRED: Priority safety request"; other requests: "WIRED: New legal or safety request". Body: "A request is awaiting review. Sign in to WIRED and open Staff Tools > Legal & Safety Reports." Do not include the report category, reporter email, content, evidence, receipt ID or direct record link in the email.
- Use the request ID as an internal idempotency key with a provider that supports deduplication. Acknowledge only after a confirmed provider acceptance using wired_legal_alert_finish(id, lease, true). On failure acknowledge false for delayed retries; crash or timeout leaves the lease to expire. Provider acceptance is not proof of inbox delivery. Configure delivery/bounce monitoring and an independent escalation route for repeated failures or queue lag.
- Do not allow the worker to accept caller-provided email addresses or arbitrary message content.
- Do not enable intake until verified test messages arrive in the administration inbox and staff can review priority reports promptly. Establish backup human coverage and escalation for urgent requests, including holidays.
- Test atomic rollback, parallel workers, lease expiration, wrong lease, failures, duplicate delivery, bounce handling, role revocation, counts, and queue lag. Set a retention policy and confirm legal preservation requirements. No scheduled worker or external email credentials are configured yet.

The staff dialog displays restricted unresolved/new/priority totals on refresh. The existing release gate remains disabled.
