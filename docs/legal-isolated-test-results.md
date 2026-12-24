# Legal & safety isolated test results — December 24, 2026

## Executed
26/26 checks passed against the fetched draft branch source using JavaScript compilation and a simulated DOM:
- Syntax compilation: app.js, wired-legal-safety.js, wired-legal-staff-queue.js (ES module export normalized for the compilation check).
- Six public report categories render with online intake disabled; no third-party CAPTCHA script is loaded.
- Each of the six categories prepares a local draft, copies the exact draft into a simulated clipboard, and clears stale output on edit (18 checks).
- All 40 TOS sections are present.
- The terms, privacy and public reporting pages retain truthful draft/disabled labels.
- Staff queue and existing-member agreement feature gates remain disabled.

These are mocked frontend checks, not real-browser or end-to-end tests. Native HTML validation, actual clipboard, mobile layout, network calls, live authentication and database behavior were not exercised.

## Environment verification
The connected Supabase project was created November 18, 2026, consistent with the proposed creation date in the TOS. The only listed project and database branch are production/main. No isolated database is available through the connector. No production schema changes, test records, emails, new projects, or paid branches were created.

## Database test suite (not executed)
Run in a disposable local Supabase instance or explicitly designated test project with synthetic users only. Apply the reviewed signup, existing member, legal intake, staff queue and alerts SQL in dependency order. Before applying, confirm wired_private exists, verify the current schema and grant defaults, and finalize version references for the test fixture. Use fixture accounts with legitimate Supabase-generated JWTs; never impersonate real members.

| Test | Expected result |
|---|---|
| Signup missing/false/string consent or outdated version | Rejected; no new auth user or acceptance row |
| Signup explicit boolean consent and current version | One acceptance row, server timestamp |
| Existing member calls lookup before acceptance | false |
| Existing member sends false or wrong version | Rejected |
| Existing member accepts current version, repeats | Same timestamp, one row |
| Anon, ordinary member, community staff and bots attempt legal staff RPCs | Denied |
| Human global staff AAL1 or expired/revoked session | Denied |
| Human global staff AAL2 active session | Can list, view and update allowed transitions; audit entries created |
| Staff access removed or account banned | Subsequent RPC denied |
| All client roles attempt direct private table reads/writes | Denied |
| Anonymous/authenticated caller invokes server submission/alert RPC | Denied |
| Trusted server submits synthetic valid request | Receipt + one private request and one alert committed atomically |
| Malformed/oversized input, stale/reused CAPTCHA, wrong origin/host/action | No request persisted |
| Concurrent status transition | Only first matching expected status succeeds |
| Parallel worker claims, stale lease, provider failure | No concurrent duplicate lease; wrong lease cannot acknowledge; retry scheduled |
| Receipt response lost after database commit | Verify duplicate/idempotency strategy before production |
| Email delivery | Only generic alert in actual admin mailbox; no report data |
| Existing member declines terms | No protected service operations via UI, REST, RPC, realtime, storage or alternate routes |
| Bot/service provisioning | Deliberately authorized workflow; no fabricated human consent |

## Still required
Isolated database execution and advisors, real mobile browser tests and screenshots, full backend acceptance enforcement, CAPTCHA/gateway configuration, alert worker implementation and delivery testing, legally reviewed policies and operational removal/deletion procedures. Do not merge or activate production gates yet.
