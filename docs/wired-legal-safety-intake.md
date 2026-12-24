# WIRED legal and safety intake — release specification

Status: design only; do not publish as a functioning contact form until backend, staff workflow and receipt delivery are tested.

## Public Legal & Safety page
Accessible without an account from registration, login, and footer. Also available in Settings. Link the finalized versioned Terms and Privacy Policy and public request forms. Use WIRED Administration branding. Do not publish personal contact details unnecessarily. Official contact: WIREDAdministration@gmail.com (created by the WIRED owner; monitoring and delivery must be tested). Use this inbox for general support, legal, safety, privacy, security and general copyright inquiries. It does not replace a functioning public intimate-image removal mechanism or a registered DMCA agent. Do not send intimate images, suspected illegal material, passwords, or identity documents by email.

## Public request types
- General support/legal inquiry: reply email, subject, description.
- Safety and abuse: reply email, content/member identifier or URL, factual description. Existing member flags remain available for signed-in members.
- Nonconsensual intimate image removal: victim or authorized representative, contact details, information sufficient to locate the material, good-faith assertion of nonconsent, electronic or physical signature, optional details necessary to verify authority. No account required. Do not require re-uploading intimate imagery. Acknowledge with receipt and timestamp; prioritize 48-hour deadline for valid requests where applicable, remove qualifying material and make legally required efforts to remove known identical copies. Provide status and decision communication. Do not expose reporter details to the reported member.
- Copyright: route to a real designated agent; receive notices with signature, copyrighted work identification, location of infringing material, contact details, good-faith statement and accuracy/authority under penalty of perjury. Provide counter-notice route with statutory elements, appropriate notifications and restoration procedure. Register and maintain a designated agent if seeking applicable DMCA safe harbor. A third-party agent may help with privacy but required service-provider disclosures must still be reviewed.
- Privacy requests: access/correction/deletion/other applicable right, reply email, account identifier, request description. Minimize information and verify identity proportionately through a secure follow-up. Do not collect identity documents by default.
- Security vulnerabilities: reply address, affected feature, impact and safe reproduction information. Ask reporters not to include secrets or other users' personal data.

## Backend and permissions
Implement a dedicated public intake endpoint with server-side validation, bounded lengths, bot mitigation, abuse throttling, appropriate origin controls and safe error responses. Do not grant anonymous clients direct read/update access to stored requests. Store records and audit events in a private or appropriately protected schema; no public access. Only WIRED owners and authorized app administrators can access legal/safety requests, not community staff. Separate privacy/security requests from ordinary moderation flags where appropriate. Receipt IDs must be unguessable, not authorization by themselves; verify request ownership for status access. Do not place sensitive report text in email notifications or general analytics/logging. Use a verified secure channel for staff alerts and requester responses. Establish retention and restricted evidence preservation.

## Law enforcement inquiries and reporting
Direct agency inquiries, preservation requests and legal process to WIREDAdministration@gmail.com. Verify official agency identity, scope and legal authority independently before disclosing records; arrange secure delivery, log the request and response, restrict access to authorized global staff, and apply legal preservation requirements. Email is not a substitute for required service of process or emergency dispatch. WIRED may report reasonably suspected illegal activity or serious threats to safety to appropriate law enforcement, emergency services, or authorized safety organizations, and will make reports when required by law. Relevant information may be preserved or disclosed only as legally permitted or required. Do not promise automatic reporting of every rule violation or unrestricted access to member data.

## Internal child safety procedure
Use existing reporting/escalation tools, with a high-priority global route for suspected exploitation. Restrict evidence access, avoid redistributing or downloading illegal content, preserve evidence and report qualifying incidents via the appropriate NCMEC electronic service provider process as required by applicable law. Maintain incident records, trained authorized staff, and a documented escalation process. Verify legal duties and timelines before launch.

## Testing and launch
Test public submissions without an account, access isolation, malicious input, duplicate reports, receipt and notification delivery, response workflow, removal of content and known duplicates, staff permissions, deadlines and escalation, privacy identity verification, and retention. Keep legal terms in draft until public contacts, policies, forms and processes are operational. Existing members' reacceptance and new signup enforcement require end-to-end testing; don't fake acceptance or silently backdate it.

Official references for review:
- FTC: https://www.ftc.gov/business-guidance/resources/complying-take-it-down-act
- U.S. Copyright Office: https://www.copyright.gov/dmca-directory/
- U.S. Copyright Office: https://www.copyright.gov/512/
- NCMEC: https://www.missingkids.org/gethelpnow/cybertipline

## Implementation candidates added December 24, 2026
- `docs/legal-intake-release.sql`: isolated private queue and service-role-only submission RPC. No direct client read or update access. The secondary email quota does not apply to intimate-image notices.
- `docs/legal-intake-edge-candidate.ts`: disabled-by-default endpoint with origin allowlist, bounded request body, per-category field validation, Turnstile server verification and receipt only after database confirmation. Source/global throttling, CAPTCHA configuration and actual alert delivery remain release blockers. No browser integration or staff dashboard yet. The public preview remains an email drafting aid.
- `docs/existing-member-terms-release.sql`: explicit authenticated acceptance and lookup, with database timestamp and no fabricated backfill. Still requires a signed-in acceptance screen and comprehensive server-side enforcement across API/RLS/storage/realtime routes.
- Tests required: anonymous and authenticated direct queue/RPC access denied; service role can insert only through approved validated workflow; simultaneous cap tests; CAPTCHA failure/reuse/hostname/action mismatch; invalid/oversized data and timeouts; no secrets or report contents in logs; real staff notification and privacy isolation; receipt recovery and duplicate handling; verify legal timelines; acceptance false/wrong version denied, repeat acceptance preserves timestamp, member A cannot record for member B. Test in isolated environment before applying any SQL or deploying the endpoint.
