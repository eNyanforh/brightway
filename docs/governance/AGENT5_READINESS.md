# BrightWay engineering and release report · Agent 5 · draft #246

**Hold merge and deployment.** [Requirements matrix](MVP_REQUIREMENTS.md) and [current checks](https://github.com/eNyanforh/brightway/pull/246/checks). Keep each result attached to its tested SHA. New work in this report is a test obligation until confirmed by the PR evidence. No production or hosting authority.

## Engineering baseline

Main 1cfd5d919ea266fb37a0f43d4b46a7d13522dafa. Takeover head b34e02e810dc076aaa9a46e1316531cbe89be6be, 87 commits, 225 changed files, +12873/−336. GitHub returned 251 branches and 55 open PRs including #246, with no submitted review or inline thread on #246. Treat component PRs as history, avoid replay. Original master and sprint hashes matched the [freeze](MVP_SCOPE_FREEZE.md).

All seven baseline runs passed. [Regression](https://github.com/eNyanforh/brightway/actions/runs/52386500541) included 536 frontend passes. The unconfigured backend run on Node 22 had 523 passes and 60 skips. [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52386500648) passed 110 fresh and 110 restored with zero skips and preserved a student and scoped dashboard on populated upgrade. [Campus](https://github.com/eNyanforh/brightway/actions/runs/52386500710) passed 14 and [management](https://github.com/eNyanforh/brightway/actions/runs/52386500787) passed 204. [Combined](https://github.com/eNyanforh/brightway/actions/runs/52386500506) passed six desktop/mobile journeys, matched 120 migration checksums and 204 table manifests, recovered two private files and checked two reversed payments and two revoked grants using 7f99c6344ecef146e4696d331e79366ac7acc974. [Container packaging](https://github.com/eNyanforh/brightway/actions/runs/52386500556) was isolated.

[Opportunities](https://github.com/eNyanforh/brightway/actions/runs/52386500603) covered 390/768/1280 Chromium. Preserve Scholarship publisher MFA and offer history, Jobs restricted-role and concurrent decision tests, Event private answers and selection in the combined journey and Challenge team consent, capacity, project replay and reviewer scope. [Challenge register](../challenges-phase-2.md) retains 54/56 scoped. For 49, hosted staff must follow an actual staging notification through MFA and reload, check expired and withdrawn access and excluded recipients. For 53, restore independent database and private object snapshots at a common cutoff, reconcile historical finals and notifications, compare object hashes and verify outsider denial. The desktop job recovered five synthetic objects.

## Security and authorization verification

|Boundary|Evidence and failure condition|
|---|---|
|Identity and workspace|signup-publication.mjs rejects pre-approval publishing and expired sessions. Manual identity, credential and management SQL tests cover separated reviewers, failed audit rollback, revoked sessions and preserved attribution. Operational staff must still witness queue totals and professional-photo standards.|
|Organization, Learning and publishing|organization-journey.mjs and learning.database.test.js cover approved publishing, admissions and selection. OrganizationStaffAudit records program, cycle, listing and decision changes. Only notification read and dismissal fields should change on application events.|
|Discovery and messages|network.database.test.js, discovery-stream.js and global-journey.js cover blocked parties, private dismissals, connection consent and stream reconnect. Check session again after account switch and direct replay. Never infer contact visibility from search results.|
|Campus|Mixed-role registration revocation and delegated enrollment tests separate registration from academic management. Grade School and TVET previously recorded the placement event alone on implicit membership activation. Require the associated member event, actor, origin, version and exactly one transition after stale replay.|
|Money|billing.database.test.js and grade-school.database.test.js cover retry, payment races, pending funds, reversals, consent, revoked access and audit rollback. InstitutionalEntry and platform ledger amounts remain separate.|
|Retention|check-audit-role.sql checks 20 trigger-protected relations plus six event histories with grant checks. audit-role.database.test.js exercises missing and excessive privileges. Mutable notice timestamps and narrowly permitted purged identity feedback cleanup remain functional. Inspect inherited and assumable roles, cascade deletion and hosted retention separately.|

No blanket security attestation. Check direct requests as well as navigation. Stop promotion on missing history, stale grants, unredacted private fields or any unresolved high or critical finding. Keep hosted retention and role verification open.

### Master §23 transition inventory · S13.06 and S14.01

[Fresh and restored PostgreSQL with populated upgrade](https://github.com/eNyanforh/brightway/actions/runs/52391569590/job/162057176737) at 42bd04e3ccb6564e44f09deba7fb2db94bec9168 passed 110 twice, zero skips. The inventory pairs static inspection of backend/src/modules with the corresponding backend/test database journeys. Scoped verification covers the eight §23 categories, recovery, and independent management. It does not establish hosted privileges, human approval, or exhaustive testing of every input combination.

|Transition|Actor and history written in the transaction|Positive and negative evidence|
|---|---|---|
|Verification decision|credential.service records review, revision, actor, old/new state and note in CredentialAuditEvent. manual-identity-review.service records actor, target, attempt and states in ManualIdentityAudit. Feedback belongs to the retention-controlled attempt.|credentials and manual-identity-review test races, revoked review, correction history, protected snapshot and attempt purge. Reject arbitrary note edits.|
|Organization approval or rejection|organization.service appends OrganizationRequestAudit with request, actor, version and decision. Organization-profile and posts services retain the staff actor in OrganizationStaffAudit.|organizations and organization-profile cover conflicting roles, decision races, failed audit rollback, stale edits and revoked staff. Combined journey tests publisher authority.|
|Name or photo decision|identity-name-change.service and profile-photo-review.service link IdentityNameChangeAudit and ProfilePhotoReviewAudit to request/review, subject and decision.|identity-name-change and profile-photo-review race proof claims and reviewer decisions. Preserve the last approved portrait and roll back failed changes.|
|Permission change|management-provisioning stores operator, target, capability and prior version in ManagementStaffAudit. organization-staff.service records previous and next grants. campus.service records membership, permission, scope, version and actor in VirtualCampusAudit.|management, organization-staff, campus-foundation and registrar-boundary exercise staff re-entry, conflicting roles, grant and revocation. Reusing an invitation cannot restore old grants.|
|Billing and reconciliation|billing-core and billing.service append BillingAudit for charge, allocation, payment decision, notice and adjustment linked to ledger sources. institutional-finance appends InstitutionalEntry and FINANCE_* history for entries, review and close.|billing and grade-school race charge and payment requests, retry, reject cross-campus allocation, block self-review, test late notices and rollback. Retain originals on reversal.|
|Campus activation and enrollment|campus.service records ACTIVATE, PAUSE and RESUME with campus version. Grade School and TVET record REGISTERED or ENROLLED, placement status and linked membership status. degree.service records authorized changes under DEGREE_* actions.|campus, campus-foundation, grade-school and tvet cover activation races, foreign keys, unassigned teachers, duplicate registration, private drafts and repeated stale activation. Check membership event actor, source and version exactly once.|
|Official messaging|messaging.service writes ManagementAction OFFICIAL_MESSAGE with internal staff, target, request key, reason and saved message while exposing the public platform sender.|messaging verifies the exact stored actor/message, private attachments, connection loss and blocked access.|
|Moderation and privileged operations|management-cases.service uses recordOperation in management-operations.service for CASE_* with reason, actor and case target. The same writer records account and organization interventions.|management-operations exercises case ownership, moderation conflicts, restricted queues, session revocation, failed history rollback and one removal event.|
|Recovery and MFA|password-reset.service appends PasswordRecoveryAudit on reset and session revocation. mfa.service and management-auth.service write MfaAudit and ManagementStaffAudit independently.|password-recovery, mfa and management race token or backup use and deny stale access after reset.|

History timestamps are supplied by the database or service clock. The restricted role test checks 20 trigger-backed relations and six additional event histories. Missing cleanup/notification rights fail, as do unexpected destructive and field-specific grants. Event histories without update triggers depend on column privileges. Application actors receive no database credentials. Keep the operational preflight and backup/retention review mandatory.

Server-side authorization coverage includes independent people and staff sessions, issuer scope, tenant and program isolation, assigned classes, reviewer conflicts, expired and withdrawn grants, and denied writes. The cards below pair controls to witnesses. T05 includes a TVET-specific consent, limited balance and suspension check. U06 includes personal statement isolation, cancellation and independent review in campus-foundation. F1–F4 retain full witness requirements for every engine.

## Performance and capacity · S14.07

[First staged CI job](https://github.com/eNyanforh/brightway/actions/runs/52390453944/job/162053363725) at 0d9de1afa4daef47cb6346c11cb7607f5bb39274. Times are nearest-rank p95 milliseconds with successful operations as denominator. Agent 4 reported 329/150 for search/send at 25 users. Different machines, fixtures and pacing prevent an improvement claim.

|Sessions|Operations|Explore|People|Thread|Roster + denial|Send|429|Unexpected|
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|10|400|101|46|23|32|28|0|0|
|25|1000|134|77|34|54|42|0|0|
|50|2000|210|163|88|116|98|0|0|
|100|4000|3635|2952|1619|302|572|0|0|

Reads met 750 ms through 50. Explore, search and thread missed at 100. Sends met 1500 ms. No unexpected operation errors or observed disclosure in the probes. These are loopback service timings, excluding HTTP middleware and external providers. Stress is exploratory. Do not size a host from this run.

Reproduce with the pilot job in .github/workflows/campus-combined.yml using Node 24, PostgreSQL 16 and an empty disposable database. No application URLs in the workload process. The fixture checks 1,000 accounts, 10,000 organization posts, 20,000 initial messages, 500 learners and three schools. Each session rotates five operations eight times with 0.8–1.2 s think time. Twelve pooled connections. Three administrators supply authorized rosters. Foreign-roster denials contribute to roster timing. Verify returned message IDs against stored rows and private thread content, record 429 separately and fail on unexpected errors.

The successor adds explicit planner statistics after seeding and two simultaneous registration attempts per school at each stage. Check three distinct registrations, three platform charges and three matching $1 entries per stage, each with both histories. Six service samples per stage make registration p95 the maximum. Keep these probes separate from message counts and institutional payment concurrency tests. Require no missing or duplicate effects. Read the exact SHA's PILOT, TRANSACTIONS and SESSION lines in the [PR checks](https://github.com/eNyanforh/brightway/pull/246/checks) before assigning credit.

[Browser evidence at the same revision](https://github.com/eNyanforh/brightway/actions/runs/52390453944/job/162053364250) recorded session reads of 58 ms at desktop 1280 and 56 ms at mobile 390 with emulated 4G. Tablet-width 768 and Android-profile 360 on slow 3G measured 435 and 424 ms respectively. At 360 the probe used 4× CPU slowdown. Chromium checked the published post on resize, then a separate same-context probe checked authenticated fetch, offline failure and successful reconnect. The original session then expired and the API returned 401 with no-store. Single samples on emulated links, no physical hardware or full-page timing claim.

### Repeat with transaction reconciliation

[42bd04e3ccb6564e44f09deba7fb2db94bec9168 pilot](https://github.com/eNyanforh/brightway/actions/runs/52391569542/job/162057176692) ran after ANALYZE on the five bulk-loaded tables. All stages met the provisional limits. No throttles, unexpected failures, observed cross-tenant disclosures or missing or duplicate probe effects. Each stage returned exactly three registrations, charges, ledger entries and matching history from six attempts. The earlier stress result remains relevant because shared runners and planner state vary. Do not attribute the entire difference to ANALYZE.

|Sessions|Explore|People|Thread|Roster + denial|Send|Registration retry|
|---:|---:|---:|---:|---:|---:|---:|
|10|49|34|19|22|23|78|
|25|57|34|16|24|22|63|
|50|65|38|24|29|32|81|
|100|37|67|35|49|45|114|

[Combined browser job on that SHA](https://github.com/eNyanforh/brightway/actions/runs/52391569542/job/162057177409) failed a desktop receipt check after a detached route.fetch connection reset on GET /my-campus/degrees. The next revision sends Campus requests through the same Vite proxy as signup and closes the loopback listener between journeys. Require six passes and the entire recovery sequence on the successor.

## Institutional witness sheet · 19 cases pending

Use the complete [case cards and shared procedures](../development/virtual-campus/ROLE_CASES.md) in order on one approved revision. S, T, U identify the three institutions. The middle column identifies related automated checks, with no implied role sign-off. Use backend/test/{grade-school,tvet,campus-foundation,billing}.database.test.js (G, T, C, B), tests/campus/campus-live.mjs (L), and backend/test-support/registrar-boundary.js (R). A control tested on another engine is only a comparator.

|Card|Related synthetic check|Institutional witness must demonstrate and countersign|
|---|---|---|
|S01|G setup, C activation and pause|School lead configures the timetable, pauses and resumes, then verifies an outsider stays excluded.|
|S02|R, G placement and progression, B semester retry|Registrar activates one admitted pupil, reconciles one charge and history, loses access on revocation.|
|S03|G assignment, draft and final reports|Assigned teacher publishes, marks and corrects work. Unassigned teacher tries the same link.|
|S04|L, G waiting and suspension|Pupil compares waiting and active My Campus, submits work and tries a peer report.|
|S05|G confirmation and absence notification|Guardian compares pending and confirmed access. Confirm only final results and permitted attendance appear.|
|S06|G institutional statements and revoked consent|Sponsor and safeguarding lead run P1–P3 including minor consent, expiry, offline limits and copied links.|
|S07|G payment race and reversals, L|Cashier and independent approver run F1–F4, reconcile receipts, adjustments and close against the separate platform ledger.|
|T01|T intake setup, C mixed engines|Training lead configures program and intake, checks conflicting schedules and cross-engine denial.|
|T02|T retakes and draft isolation, L|Instructor records absence and successive attempts. Verify earlier work survives and another instructor is denied.|
|T03|T completion and revocation, L|Trainee submits work, sees released results and checks certificate state before and after revocation.|
|T04|R, T capacity race, B intake unit|Registrar activates one learner and reconciles the intake charge. Repeat after grant withdrawal.|
|T05|T consent, statement and supporter revocation|Sponsor and safeguarding lead repeat P1–P3 on TVET records including attempted grade access.|
|T06|T issue and sponsor statement, B platform separation|Finance team repeats F1–F4 on intake statements and checks discounts, receipts and independent reversal.|
|U01|C activation and scoped grants|Institution lead enables approved foundation only, grants and removes delegated access and checks tenant separation.|
|U02|C course and roster boundaries|Academic lead configures the program, section and lecturer. Attempt registration without the registrar grant.|
|U03|C D14 mixed grant withdrawal|Registrar links applicant, checks placement, term history and approved registration. Revoke register while retaining management.|
|U04|C private lessons, corrected assessments|Lecturer posts a resource, verifies timetable, attendance and draft visibility. Try an unassigned section.|
|U05|C invitations, suspension and assessment history|Student accepts invitation, verifies no staff rights and checks own published history only.|
|U06|C statement, self-review denial and cancellation|Finance lead demonstrates F1–F4 within approved scope. Record unsupported steps as blocked. Keep gated features closed.|

For every role run X1–X3. Log SHA, case, UTC, account alias, grant, device and assistive technology, expected and actual status, state before/after reload, redacted evidence reference, defect ID and institutional/security countersignatures. Require zero wrong-tenant data or side effects, duplicate entries or inaccessible critical steps. Preserve failed cases and retest on the corrected SHA. No real pupils or payments.

## Release responsibilities and exit conditions

### A · Engineering
- [ ] Check all seven runs at the exact candidate. Inspect both Node jobs, fresh, populated upgrade and restored SQL, combined rollback and private file recovery. Investigate any failed assertion or scope drift. The PR body records the exact successor checks.
- [x] Review the stress result on repeat runs. If still above target, capture planner and pool wait timings on synthetic data. Keep hosted sizing open.
- [x] Reconcile S13.06 against master §23 and S14.01 against role controls. Institutional execution remains separate.

### B · Private staging 
- [ ] After separate owner clearance, infrastructure lead follows [private staging](../../PRIVATE-STAGING.md). Isolate network, DNS, TLS, per-purpose private buckets, restricted runtime, migration role and clean independent recovery targets. Deny public reachability and anonymous object reads.
- [ ] Security lead runs the catalog check as actual runtime, verifies MFA realm separation, recipient allowlist, malware rejection, rate policy, log redaction, cleanup heartbeat and alert receipt. Use secret storage outside Git. Require zero disclosure and demonstrated shutdown.
- [ ] Recovery lead runs [recovery](../development/virtual-campus/RECOVERY.md) and [Challenges preflight](../development/challenges-phase-2/STAGING.md). Require at most 24 h data loss and 4 h restore. Reconcile tables, audit, academic records, receipts, files, prior service and current permissions before resuming. Preserve evidence privately.

### C · Human acceptance
- [ ] Institution and safeguarding leads execute the 19 cards including physical Android, tablet, keyboard and screen reader. Verification and management supervisors separately reconcile identity, education, experience, photo review and role-specific dashboard and queue counts against independent source records. Document rejected and reassigned cases.
- [ ] Security, institutional finance and registrar leads sign consent, withdrawal, audit retention, progression, timetables and financial recovery after resolving discrepancies. Keep Degree sponsorship, automated progression, awards and official transcripts closed.

### D · Owner
- [ ] Name three eligible Liberia pilot institutions and accountable witnesses. Obtain written grading, placement, correction, minors, fee, retention and consent policies. D01–D15 remain in force.
- [ ] Decide host, budget, endpoints, restricted synthetic preview, providers, support contacts and final service thresholds. Authorize each external step separately. Require security clearance and signed results before any merge or release decision. Real data and live payment activation remain outside this authorization.
