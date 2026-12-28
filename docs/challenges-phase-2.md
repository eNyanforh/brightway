# Challenge registration and submission — draft

Base 89d6b58. No deployment or merge approval. This branch is an incremental implementation, unsuitable for launch.

## Boundary

In Competition settings opt into separate registration before publication. Existing opportunities retain the Phase 1 OpportunityApplication and post flow. The workflow selection locks at publication. The old application endpoint rejects opted-in registrations. New entries have their own dashboard in My Applications. They never populate public facepiles or expose a public project by default.

The authenticated opportunities router accepts GET and POST under /opportunities/:id/entries and its /organization-workspace/:organizationId prefix. File download uses /files/:fileId. Participants upload to /files. GET /challenge-entries lists the current account's entries and invitations. Scope checks run again after reads of private object bytes. Generic account and organization rate limits apply. R2 must use an independent private application bucket. See [isolated provider settings](jobs-scholarship-release.md#storage-and-staging).

## State and scope

- CREATE reserves one place, including for a draft or incomplete team. At capacity the entry becomes WAITLIST. Manual promotion of the earliest waiting entry (createdAt then ID) returns it to DRAFT when space is available and registration remains open. The registration cutoff locks rosters and promotions. Existing reserved drafts retain the Phase 1 ability to finish. The first round deadline closes the project editor and project mutations even when the listing is still published. No automatic promotion or implied entitlement. Entries sort by createdAt then ID.
- DRAFT or RETURNED → PENDING requires leader confirmation, member declarations and valid team size. Pending invitations close. Staff may return for correction, approve or reject. APPROVED permits round one during the submission window. Authorized disqualification, rejection and withdrawal release places. Terminal entries preserve history.
- A partial unique index enforces one ACTIVE seat per challenge and account, including leaders. The opportunity lock serializes capacity and roster changes. Every mutation checks the competition and entry versions. Stale writes return conflict. Reload before resubmitting an uncertain command. SAVE, ENDORSE, SUBMIT, REVISE and RETRACT accept a UUID requestId. After a network or server error the browser retries the identical request once. The active actor, approved entry and current listing version are checked before returning an existing receipt. A changed payload conflicts. If the two-second autosave expires during an upload or while the browser reports offline, the open editor keeps the latest pending draft in memory and resumes saving when available. Rejected commands do not loop. Closing the page can discard unsaved text. No persistent browser copy of project text.
- Leaders invite exact existing usernames and manage unlocked draft rosters. Everyone accepts and declares independently. Other members do not receive personal evidence. A member edits a shared project, but only a leader finalizes it. Each other member confirms the saved project, attachments, AI disclosure and competition terms through ENDORSE. The event stores the actor, time, round, applicable terms, project and file IDs. Final submission references those confirmation versions. Another save, file mutation, revision or changed terms invalidates the confirmations. Internal notes do not invalidate them. Reload to see new confirmations. Acceptance and changes stop at registration closure. An administrator or manager may record a reason to replace a locked leader with a consenting current member. This never adds a new person. For locked RETURNED teams only, a manager may nominate a verified replacement for one active non-leader with a reason. The outgoing seat remains until acceptance, which resets all active declarations for renewed consent. Declining leaves the previous roster intact. No change to approved project rosters.
- A primary administrator or challenge manager with current management permission can assign an eligibility reviewer, promote and decide. A reviewer also needs current application review permission and an individual assignment. Authenticated staff operations use organization checks and MFA. No judging or award permissions. Check coordinator visibility and narrow permissions further before release.
- Each action appends a ChallengeChange keyed by entry and version. SUBMIT stores project fields, post references, attachment IDs, leader, roster, member declarations and competition terms. Revision never overwrites an earlier final event. After round closure, an administrator or manager may record an existing qualification with a participant-visible reason. QUALIFY retains the prior SUBMIT and opens only the immediate next configured round until its zoned deadline. The new project starts empty and uses a separate asset purpose. Registration remains closed. No ranking or selection engine. History loads 30 events at a time by descending version. Supply historyFor and an exclusive before version on the scoped entries route. Participant queries exclude notes before pagination. Project attachments retained in a final snapshot can be retrieved by the original roster and authorized managers. Private objects use opaque IDs and SHA-256 byte checks. Reconciliation covers new uploads only.
- Existing PlatformNotification delivers entry and lifecycle messages inside the transaction. The existing competition sweep handles pending registration and submission reminders. Suspended and deactivated recipients are excluded from deadline sweeps. No new scheduler. Administrators and managers may send a short announcement to active members of approved entries. The competition version serializes sends and the history records actor, message and recipient count. Review notices target the assigned competition queue. Verify unavailable destinations, expiration and retry across all messages before release.

## Migration and recovery

Follow the [PowerShell instructions](jobs-scholarship-release.md#windows-powershell-development-update) in a clean development checkout. For this draft substitute the following for the main checkout and pull after fetching origin.

~~~powershell
git switch challenges-phase-2
if ($LASTEXITCODE) { throw "Checkout failed" }
git pull --ff-only origin challenges-phase-2
if ($LASTEXITCODE) { throw "Update failed" }
~~~

Expect 90 migrations including 20261227170000_challenge_participation and 20261228111500_challenge_upload_cleanup on this base. New tables only. No historic application backfill. Do not deploy an old application binary against opted-in listings as it lacks their registration guards. Pause those listings, preserve all tables and objects, and validate recovery in a separate database before reverting. No destructive down migration.

## Acceptance register

Browser means integrated React, Express and isolated PostgreSQL with Chromium. Shared Phase 1 checks do not by themselves verify the new controls. PostgreSQL means service assertions on a disposable cluster. Local S3 means isolated S3rver, never Cloudflare. Partial includes requirements still needing implementation or explicit exercise. See backend/test-support/participation-journey.js and the PR for the exact tested revisions.

Implementation references use backend/src/modules/opportunities and frontend/src/components/opportunities unless indicated. The journey in backend/test-support/participation-journey.js runs inside the Opportunities database suite. Manual checks below remain pending. A dash means no separate provider dependency for the scoped assertion. It does not waive hosted release checks.

| # | Requirement | Evidence | Implementation or harness | Manual check | Hosted dependency |
|---|---|---|---|---|---|
|1|Administrator MFA|Verified (scoped automated evidence) — Browser — administrator password and MFA into the dedicated management list at 139b1cc|scope|Administrator signs in with MFA|—|
|2|Multi-round publication|Verified (scoped automated evidence) — PostgreSQL|Competition.jsx / competition-schema.js|Publish configured rounds and compare participant requirements|—|
|3|Both participation modes|Verified (scoped automated evidence) — PostgreSQL|Competition.jsx / competition-schema.js|Publish configured rounds and compare participant requirements|—|
|4|Eligibility settings|Verified (scoped automated evidence) — PostgreSQL and browser — issuer-matched credential projection, revision invalidation, private details excluded, configured declaration and eligibility feedback at 139b1cc|Competition.jsx / competition-schema.js|Publish configured rounds and compare participant requirements|—|
|5|Submission settings|Verified (scoped automated evidence) — Browser and PostgreSQL — round instructions, questions, post types and configurable additional required fields. SQL passed at 69f55cb, independent composer settings passed at c2285e4|Competition.jsx / competition-schema.js|Publish configured rounds and compare participant requirements|—|
|6|Explore|Verified (scoped automated evidence) — Browser — Explore through search to the submitted project at 139b1cc|OpportunitiesPage.jsx|Find listing on mobile and desktop|—|
|7|Individual registration|Verified (scoped automated evidence) — Browser — full capacity waitlist route|participation.js change|Resume and submit as an individual|—|
|8|Draft recovery|Verified (scoped automated evidence) — Browser — save and reload|participation.js change|Resume and submit as an individual|—|
|9|Supporting evidence|Verified (scoped automated evidence) — Local S3 — PDF and byte comparison|participation.js change|Resume and submit as an individual|Private storage for live file checks|
|10|Individual submission of registration|Verified (scoped automated evidence) — PostgreSQL|participation.js change|Resume and submit as an individual|—|
|11|Create team|Verified (scoped automated evidence) — PostgreSQL|change / ChallengeSeat|Invite, decline, replace and renew consent|—|
|12|Invite multiple members|Verified (scoped automated evidence) — PostgreSQL|change / ChallengeSeat|Invite, decline, replace and renew consent|—|
|13|Accept|Verified (scoped automated evidence) — PostgreSQL|change / ChallengeSeat|Invite, decline, replace and renew consent|—|
|14|Decline|Verified (scoped automated evidence) — PostgreSQL|change / ChallengeSeat|Invite, decline, replace and renew consent|—|
|15|Replace member|Verified (scoped automated evidence) — Browser and PostgreSQL — ordinary changes plus locked replacement on returned teams. Decline, consent, atomic swap, revocation and resubmission passed at 6190fe7. explicit invitation consent passed at c2285e4|change / ChallengeSeat|Invite, decline, replace and renew consent|—|
|16|Member consent|Verified (scoped automated evidence) — PostgreSQL|change / ChallengeSeat|Invite, decline, replace and renew consent|—|
|17|Team eligibility|Verified (scoped automated evidence) — PostgreSQL and browser — member requirements, declaration feedback, size, consent and renewed declarations after replacement at 139b1cc|change / ChallengeSeat|Invite, decline, replace and renew consent|—|
|18|Duplicate participation|Verified (scoped automated evidence) — PostgreSQL|change / ChallengeSeat|Invite, decline, replace and renew consent|—|
|19|Team registration|Verified (scoped automated evidence) — PostgreSQL|change / ChallengeSeat|Invite, decline, replace and renew consent|—|
|20|Reviewer assignment|Verified (scoped automated evidence) — PostgreSQL|scope / change|Reviewer returns, applicant corrects, reviewer decides|—|
|21|Return for correction|Verified (scoped automated evidence) — PostgreSQL|scope / change|Reviewer returns, applicant corrects, reviewer decides|—|
|22|Corrected evidence|Verified (scoped automated evidence) — Local S3 — replacement and access checks|scope / change|Reviewer returns, applicant corrects, reviewer decides|Private storage for live file checks|
|23|Approval|Verified (scoped automated evidence) — PostgreSQL|scope / change|Reviewer returns, applicant corrects, reviewer decides|—|
|24|Rejection|Verified (scoped automated evidence) — PostgreSQL|scope / change|Reviewer returns, applicant corrects, reviewer decides|—|
|25|Capacity|Verified (scoped automated evidence) — PostgreSQL|change / ChallengeSeat|Fill capacity, withdraw, promote and check roster locks|—|
|26|Waitlist|Verified (scoped automated evidence) — Browser|change / ChallengeSeat|Fill capacity, withdraw, promote and check roster locks|—|
|27|Approved withdrawal|Verified (scoped automated evidence) — PostgreSQL|change / ChallengeSeat|Fill capacity, withdraw, promote and check roster locks|—|
|28|Promotion|Verified (scoped automated evidence) — PostgreSQL baseline. FIFO guard passed isolated branch tests, database case passed at 69f55cb.|change / ChallengeSeat|Fill capacity, withdraw, promote and check roster locks|—|
|29|Roster lock|Verified (scoped automated evidence) — PostgreSQL — deadline boundary and audited leader correction|change / ChallengeSeat|Fill capacity, withdraw, promote and check roster locks|—|
|30|Unauthorized roster change|Verified (scoped automated evidence) — PostgreSQL|change / ChallengeSeat|Fill capacity, withdraw, promote and check roster locks|—|
|31|Submission opening|Verified (scoped automated evidence) — PostgreSQL — one second early denied, exact opening accepted|projectWindow / change / Participation.jsx|Save, interrupt, reconnect and submit with declarations|—|
|32|Individual project draft|Verified (scoped automated evidence) — PostgreSQL|projectWindow / change / Participation.jsx|Save, interrupt, reconnect and submit with declarations|—|
|33|Team project draft|Verified (scoped automated evidence) — Browser and PostgreSQL|projectWindow / change / Participation.jsx|Save, interrupt, reconnect and submit with declarations|—|
|34|Documents and images|Verified (scoped automated evidence) — Local S3 — PDF evidence, processed PNG team logo and browser project PDF|projectWindow / change / Participation.jsx|Save, interrupt, reconnect and submit with declarations|Private storage for live file checks|
|35|Repository and demo URLs|Verified (scoped automated evidence) — PostgreSQL — HTTPS and invalid scheme rejection|projectWindow / change / Participation.jsx|Save, interrupt, reconnect and submit with declarations|—|
|36|Project recovery|Verified (scoped automated evidence) — Browser — autosave and reload. The 390px journey checks offline editing, reconnection and reload. The 768px journey holds a real upload until autosave is due. See candidate CI for results.|projectWindow / change / Participation.jsx|Save, interrupt, reconnect and submit with declarations|—|
|37|Concurrent editing|Verified (scoped automated evidence) — PostgreSQL|projectWindow / change / Participation.jsx|Save, interrupt, reconnect and submit with declarations|—|
|38|Originality and AI|Verified (scoped automated evidence) — PostgreSQL and browser — AI disclosure, exact round declaration and keyboard consent by contributors at 139b1cc|projectWindow / change / Participation.jsx|Save, interrupt, reconnect and submit with declarations|—|
|39|Individual final project|Verified (scoped automated evidence) — PostgreSQL|projectWindow / change / Participation.jsx|Save, interrupt, reconnect and submit with declarations|—|
|40|Team final project|Verified (scoped automated evidence) — Browser and PostgreSQL|projectWindow / change / Participation.jsx|Save, interrupt, reconnect and submit with declarations|—|
|41|Immutable snapshots|Verified (scoped automated evidence) — PostgreSQL — prior final preserved after revision|view / historicProjectFiles / change|Compare revision history and round deadlines|—|
|42|Revision|Verified (scoped automated evidence) — PostgreSQL|view / historicProjectFiles / change|Compare revision history and round deadlines|—|
|43|History|Verified (scoped automated evidence) — PostgreSQL baseline. Six isolated projection assertions passed. Cursor and former member denial passed PostgreSQL at 69f55cb. Browser at 5faeeff loaded older events and retrieved a detached attachment from the original final.|view / historicProjectFiles / change|Compare revision history and round deadlines|Private storage for live file checks|
|44|Submission deadlines|Verified (scoped automated evidence) — PostgreSQL — registration cutoff and submission cutoff|view / historicProjectFiles / change|Compare revision history and round deadlines|—|
|45|Future rounds|Verified (scoped automated evidence) — PostgreSQL and browser — authorized qualification, protected prior final, fresh draft and consent, second-round submission and cutoff at 139b1cc|view / historicProjectFiles / change|Compare revision history and round deadlines|—|
|46|Cross-organization|Verified (scoped automated evidence) — PostgreSQL|scope / readEntryFile|Check visibility after role or roster change|—|
|47|Cross-team|Verified (scoped automated evidence) — PostgreSQL — second team denied logo and revision, member denied personal evidence|scope / readEntryFile|Check visibility after role or roster change|—|
|48|Reviewer removal|Verified (scoped automated evidence) — PostgreSQL — next document request denied|scope / readEntryFile|Check visibility after role or roster change|Private storage for live file checks|
|49|Notifications and MFA|Partially verified — hosted checks deferred. Concurrent reminders, manager announcements, audit, recipient exclusions, MFA and destination service passed at 139b1cc. Exact cutoff, stale session, recipient isolation and concurrent inbox reads passed at d7593cb. 5faeeff verified suspension, reinstatement with deduplication, expired reviewer session through MFA to the assigned entry, read persistence and keyboard navigation to round two. 014b6e5 checked active recipients, duplicate delivery and rollback in the isolated database. Hosted delivery remains open|competition.js / notifications.service.js|Follow inbox links through MFA and reload|Private application and test identities|
|50|Reports and exports|Verified (scoped automated evidence) — Browser and PostgreSQL — six CSV aggregates and per-round service totals passed at 139b1cc. SQL reconciliation and empty date range export passed at c2285e4|read / Participation.jsx|Reconcile filtered counts and CSV|—|
|51|Withdrawal and history|Verified (scoped automated evidence) — PostgreSQL — withdrawal, event versions|change / view|Withdraw and check retained history|—|
|52|Concurrency|Verified (scoped automated evidence) — PostgreSQL — last place and conflicting saves. Added request receipts and one retry on uncertain project writes. Concurrent identical receipts, changed payload and withdrawn actor checks passed at c2285e4. Lost final response with identical browser replay and one committed final passed at d7593cb|change / ChallengeChange|Compare two simultaneous editor sessions|—|
|53|Backup and restore|Partially verified — hosted checks deferred. [6190fe7 populated PostgreSQL restore](https://github.com/eNyanforh/brightway/actions/runs/52277589126/job/161669754371) matched all rows in four Challenge tables and PlatformNotification, including second-round finals. Three cleanup unit tests passed. [390px job](https://github.com/eNyanforh/brightway/actions/runs/52283076871/job/161688023053) verified interrupted PUT and concurrent delete retries at d7593cb. [Desktop job d7593cb](https://github.com/eNyanforh/brightway/actions/runs/52283076871/job/161688023570) restored five synthetic objects against the database clone. Authorized historical reads, denial and corruption checks passed. 5faeeff repeated the drill and covered completion after the cleanup lease. 014b6e5 also verified temporary object absence, restored access and byte equality. Hosted object bytes and coordinated recovery pending.|challenge-object-restore.js / participation-restore.sh|Restore independent DB and object copies, compare hashes and access|Independent restore targets|
|54|Jobs|Verified (scoped automated evidence) — PostgreSQL — shared journey|hiring.js / job-recruitment.js|Complete interview through hire|—|
|55|Scholarships|Verified (scoped automated evidence) — PostgreSQL — shared journey|opportunity.service.js / scholarship-awards.js|Review and respond to an offer|—|
|56|Phase 1|Verified (scoped automated evidence) — PostgreSQL — legacy journey|competition.js entry|Submit using legacy flow|—|

## Supplemental validation

[5faeeff integration](https://github.com/eNyanforh/brightway/actions/runs/52284068925) passed at 390, 768 and 1280 px. The [desktop job](https://github.com/eNyanforh/brightway/actions/runs/52284068925/job/161691105967) included fresh MFA, keyboard access, scoped axe checks, historical files, five synthetic objects recovered against a database clone and the combined Campus rehearsal. [Node 22 and 24](https://github.com/eNyanforh/brightway/actions/runs/52284069047) each passed 473 backend tests with 52 skipped, 490 frontend tests and 77 database tests with none skipped. Both audits were clean. Seven lint warnings remain. See PR #213 for final workflow status on the exact branch tip. Rows 49 and 53 remain partial.


[139b1cc integrated journeys](https://github.com/eNyanforh/brightway/actions/runs/52279377082) passed at 390, 768 and 1280 pixels. The desktop run included administrator MFA, Explore, the submitted project and pre-cleanup database restore. [c2285e4 desktop evidence](https://github.com/eNyanforh/brightway/actions/runs/52280599014/job/161679682752) covers receipts, composer, substitution, date filters and populated database recovery. See [continuation records](development/challenges-phase-2/HANDOVER.md).

An isolated rehearsal ran the original main journey on 88 migrations, applied migration 89, and compared complete ordered JSON projections for 40 opportunities, 20 applications, 12 organization memberships, 2 competition members and 39 competition events. All 113 matched. The local S3 journey checked private PDF integrity, correction, revocation and historic project attachment retrieval. The browser test used a synthetic authenticated session and production components. It covered autosave, reload, finalization, SQL reconciliation of three aggregate export values and scoped editor keyboard focus and overflow at 320, 360, 390, 430, 768, 1024, 1280 and 1440. The initial desktop axe check covered the project fieldset. Later CI added the organizer report, replacement invitation and second-round editor. No physical devices or assistive technology were tested.

The first draft commit's composer test matched “Format” inside the new label. The updated label passed both unchanged local composer tests. Consult the pull request for CI on the exact head.

The 768px run with loopback S3 also verified shared team evidence, private member evidence and profile redaction. Sharing a profile is optional. A teammate cannot consent for another participant. CI uses test storage adapters.

### Local baseline at cb2e2da

An instrumented copy measured the staff list and report read on page 3 with ten rows from 1,004 entries including 1,000 synthetic waitlisted accounts. Linux reported nine CPUs and 10,206,448 KiB memory. Node 24.24.0 and embedded PostgreSQL 19 beta ran locally. Each read used 38 database queries including authorization and transaction handling.

| Concurrent requests | Requests | p50 ms | p95 ms | p99 ms | Errors |
|---|---|---|---|---|---|
|1|100|34.81|54.99|180.73|0|
|4|100|68.16|120.52|129.12|0|

Small samples limit tail estimates. Repeat on the release candidate with several organizations and measure query costs before optimizing. These figures do not establish production capacity.

## Continuation

Private staging and manual acceptance are deferred. When resumed, exercise post-cutoff navigation and roster notices, compare revisions and historical files, reconcile pre-migration objects and rehearse hosted recovery. Repeat keyboard and assistive technology checks on real devices. Local benchmarks and width checks do not establish hosted performance or physical accessibility. No Cloudflare credentials or physical device evidence. Use existing processing only for PDFs, supported images and links. Direct Office/video ingestion and public publishing need separate validation. Phase 3 judging, advancement decisions and awards are out of scope.

### Failed private uploads

Apply both additive migrations before starting the server. Each new upload reserves its UUID for one hour before PUT. The asset transaction consumes the reservation. Failed transfers become eligible immediately when the database is available, even if the uploader has signed out, expired or lost authorization. The internal compensation receives only the server-generated upload UUID; asset commits still require a current authorized session. If database connectivity is lost, the original reservation remains unless its cleanup already completed; hosted recovery and pre-migration inventory remain separate acceptance gates. Each minute the server claims up to 25 due records and retries failures with exponential backoff capped at an hour. The worker preserves existing ChallengeAsset rows including historical versions and checks application file keys. Monitor overdue rows and repeated attempts. A restore must pair the database and the object store at the same point in time. Keep cleanup stopped until they agree. Pre-migration orphans require a separate inventory review.

### Campus compatibility rehearsal

The 1280px PR 213 job checks out only the pinned #245 Prisma directory at b01f1aa for comparison. The temporary schema preserves the Campus relations and adds the Challenge models, Account.seats and Opportunity.entries. The job rejects conflicting migration files, validates the schema, generates a client, compares clean and populated migration histories and hashes seven populated tables across the upgrade. It reruns the shared Opportunities database test against the clean combined database. At d7593cb all 110 migration checksums matched, the seven populated tables were unchanged and the combined Opportunities test passed. This check covers a fixed revision. Refresh it before integration if either side changes. No branch merge or deployment.

### Evidence still required from an isolated hosted environment

This workspace has no R2_APPLICATION_BUCKET, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID or R2_SECRET_ACCESS_KEY. No authorized private test endpoint, independent restore bucket, backup snapshot or hosted test identities were supplied. Keep secrets outside the repository and PR. Use only synthetic data in an isolated nonproduction account.

- Row 49. Verify an expired reviewer session returns through MFA to the assigned entry. Read a participant reminder, reload, follow the link, then retry after expiry and revocation. Compare the recipient, read state and event count with the database. Check that reprocessing the same deadline creates no duplicates. Record the tested revision and redacted results.
- Row 53. Capture a consistent database backup and object inventory including personal evidence, a logo and a detached attachment retained by an earlier final. Record byte lengths and SHA-256 digests. Restore into separate empty private storage and an independent database with workers stopped. Match every referenced ID, length and digest. Verify an authorized download, anonymous denial, former-member denial, revoked reviewer denial and detection of a corrupted synthetic copy. Confirm cleanup preserves every referenced version before resuming the test worker. Record missing and extra keys, elapsed recovery time and scope of the snapshot. A database-only restore or a local test adapter cannot establish hosted recovery.
- Accessibility. Repeat the organizer, reviewer, replacement and participant journeys using a physical mobile device and a screen reader, checking keyboard order, errors, announcements and restored focus. Record the device, browser and assistive technology used.
