# Challenge registration and submission — draft

Base 89d6b58. No deployment or merge approval. This branch is an incremental implementation, unsuitable for launch.

## Boundary

In Competition settings opt into separate registration before publication. Existing opportunities retain the Phase 1 OpportunityApplication and post flow. The workflow selection locks at publication. The old application endpoint rejects opted-in registrations. New entries have their own dashboard in My Applications. They never populate public facepiles or expose a public project by default.

The authenticated opportunities router accepts GET and POST under /opportunities/:id/entries and its /organization-workspace/:organizationId prefix. File download uses /files/:fileId. Participants upload to /files. GET /challenge-entries lists the current account's entries and invitations. Scope checks run again after reads of private object bytes. Generic account and organization rate limits apply. R2 must use an independent private application bucket. See [isolated provider settings](jobs-scholarship-release.md#storage-and-staging).

## State and scope

- CREATE reserves one place, including for a draft or incomplete team. At capacity the entry becomes WAITLIST. Manual promotion of the earliest waiting entry (createdAt then ID) returns it to DRAFT when space is available and registration remains open. The registration cutoff locks rosters and promotions. Existing reserved drafts retain the Phase 1 ability to finish. The first round deadline closes the project editor and project mutations even when the listing is still published. No automatic promotion or implied entitlement. Entries sort by createdAt then ID.
- DRAFT or RETURNED → PENDING requires leader confirmation, member declarations and valid team size. Pending invitations close. Staff may return for correction, approve or reject. APPROVED permits round one during the submission window. Authorized disqualification, rejection and withdrawal release places. Terminal entries preserve history.
- A partial unique index enforces one ACTIVE seat per challenge and account, including leaders. The opportunity lock serializes capacity and roster changes. Every mutation checks the competition and entry versions. Stale writes return conflict. Reload before resubmitting an uncertain command. No transparent replay of committed responses yet.
- Leaders invite exact existing usernames and manage unlocked draft rosters. Everyone accepts and declares independently. Other members do not receive personal evidence. A member edits a shared project, but only a leader finalizes it. Each other member confirms the saved project, attachments, AI disclosure and competition terms through ENDORSE. The event stores the actor, time, round, applicable terms, project and file IDs. Final submission references those confirmation versions. Another save, file mutation, revision or changed terms invalidates the confirmations. Internal notes do not invalidate them. Reload to see new confirmations. Acceptance and changes stop at registration closure. An administrator or manager may record a reason to replace a locked leader with a consenting current member. This never adds a new person. For locked RETURNED teams only, a manager may nominate a verified replacement for one active non-leader with a reason. The outgoing seat remains until acceptance, which resets all active declarations for renewed consent. Declining leaves the previous roster intact. No change to approved project rosters.
- A primary administrator or challenge manager with current management permission can assign an eligibility reviewer, promote and decide. A reviewer also needs current application review permission and an individual assignment. Authenticated staff operations use organization checks and MFA. No judging or award permissions. Check coordinator visibility and narrow permissions further before release.
- Each action appends a ChallengeChange keyed by entry and version. SUBMIT stores project fields, post references, attachment IDs, leader, roster, member declarations and competition terms. Revision never overwrites an earlier final event. After round closure, an administrator or manager may record an existing qualification with a participant-visible reason. QUALIFY retains the prior SUBMIT and opens only the immediate next configured round until its zoned deadline. The new project starts empty and uses a separate asset purpose. Registration remains closed. No ranking or selection engine. History loads 30 events at a time by descending version. Supply historyFor and an exclusive before version on the scoped entries route. Participant queries exclude notes before pagination. Project attachments retained in a final snapshot can be retrieved by the original roster and authorized managers. Private objects use opaque IDs and SHA-256 byte checks. Historical downloads and cleanup reconciliation remain open.
- Existing PlatformNotification delivers entry and lifecycle messages inside the transaction. The existing competition sweep handles pending registration and submission reminders. No new scheduler. Review notices target the assigned competition queue. Verify unavailable destinations, expiration and retry across all messages before release.

## Migration and recovery

Follow the [PowerShell instructions](jobs-scholarship-release.md#windows-powershell-development-update) in a clean development checkout. For this draft substitute the following for the main checkout and pull after fetching origin.

~~~powershell
git switch challenges-phase-2
if ($LASTEXITCODE) { throw "Checkout failed" }
git pull --ff-only origin challenges-phase-2
if ($LASTEXITCODE) { throw "Update failed" }
~~~

Expect 89 migrations including 20261227170000_challenge_participation on this base. New tables only. No historic application backfill. Do not deploy an old application binary against opted-in listings as it lacks their registration guards. Pause those listings, preserve all tables and objects, and validate recovery in a separate database before reverting. No destructive down migration.

## Acceptance register

Browser means integrated React, Express and isolated PostgreSQL with Chromium. Shared Phase 1 checks do not by themselves verify the new controls. PostgreSQL means service assertions on a disposable cluster. Local S3 means isolated S3rver, never Cloudflare. Partial includes requirements still needing implementation or explicit exercise. See backend/test-support/participation-journey.js and the PR for the exact tested revisions.

| # | Requirement | Evidence |
|---|---|---|
|1|Administrator MFA|Partial — added administrator sign-in and Phase 2 management journey, pending CI|
|2|Multi-round publication|PostgreSQL|
|3|Both participation modes|PostgreSQL|
|4|Eligibility settings|Partial — exact declaration text and feedback implemented. Credential fixture at ee1cb8e failed issuer pair constraint, corrected with synthetic organization ID. Rerun pending|
|5|Submission settings|Partial — round instructions, questions, post types and configurable additional required fields. SQL passed at 69f55cb, composer journey pending|
|6|Explore|Partial — Phase 2 Explore search to submitted project added, pending CI|
|7|Individual registration|Browser — full capacity waitlist route|
|8|Draft recovery|Browser — save and reload|
|9|Supporting evidence|Local S3 — PDF and byte comparison|
|10|Individual submission of registration|PostgreSQL|
|11|Create team|PostgreSQL|
|12|Invite multiple members|PostgreSQL|
|13|Accept|PostgreSQL|
|14|Decline|PostgreSQL|
|15|Replace member|Partial — ordinary changes plus locked replacement on returned teams. Decline, consent, atomic swap, revocation and resubmission passed at 6190fe7. UI pending|
|16|Member consent|PostgreSQL|
|17|Team eligibility|Partial — size, consent, member requirements and forced reconfirmation on exceptional replacement. Database passed at 6190fe7. Eligibility feedback pending|
|18|Duplicate participation|PostgreSQL|
|19|Team registration|PostgreSQL|
|20|Reviewer assignment|PostgreSQL|
|21|Return for correction|PostgreSQL|
|22|Corrected evidence|Local S3 — replacement and access checks|
|23|Approval|PostgreSQL|
|24|Rejection|PostgreSQL|
|25|Capacity|PostgreSQL|
|26|Waitlist|Browser|
|27|Approved withdrawal|PostgreSQL|
|28|Promotion|PostgreSQL baseline. FIFO guard passed isolated branch tests, database case passed at 69f55cb.|
|29|Roster lock|PostgreSQL — deadline boundary and audited leader correction|
|30|Unauthorized roster change|PostgreSQL|
|31|Submission opening|PostgreSQL — one second early denied, exact opening accepted|
|32|Individual project draft|PostgreSQL|
|33|Team project draft|Browser and PostgreSQL|
|34|Documents and images|Local S3 — PDF evidence, processed PNG team logo and browser project PDF|
|35|Repository and demo URLs|PostgreSQL — HTTPS and invalid scheme rejection|
|36|Project recovery|Browser — autosave and reload|
|37|Concurrent editing|PostgreSQL|
|38|Originality and AI|Partial — per-member confirmation and AI disclosure tested, organizer-defined round declaration and exact-text confirmation passed PostgreSQL at 69f55cb, new UI journey pending|
|39|Individual final project|PostgreSQL|
|40|Team final project|Browser and PostgreSQL|
|41|Immutable snapshots|PostgreSQL — prior final preserved after revision|
|42|Revision|PostgreSQL|
|43|History|PostgreSQL baseline. Six isolated projection assertions passed. Cursor and former member denial passed PostgreSQL at 69f55cb. Browser check pending.|
|44|Submission deadlines|PostgreSQL — registration cutoff and submission cutoff|
|45|Future rounds|Partial — manager QUALIFY after prior final and cutoff, separate project and files, fresh confirmations. 12 isolated checks passed. PostgreSQL passed at 69f55cb. Later-round browser verification pending|
|46|Cross-organization|PostgreSQL|
|47|Cross-team|PostgreSQL — second team denied logo and revision, member denied personal evidence|
|48|Reviewer removal|PostgreSQL — next document request denied|
|49|Notifications and MFA|Partial — redirect allowlist and later-round 24-hour sweep implemented. Concurrent sweep and destination service passed at 69f55cb. Manager announcement audience, duplicate prevention and audit tests added. MFA and hosted delivery verification pending|
|50|Reports and exports|Partial — CSV and date-filtered baseline, added qualified, awaiting and final counts by round. Expanded SQL and CSV checks pending CI|
|51|Withdrawal and history|PostgreSQL — withdrawal, event versions|
|52|Concurrency|PostgreSQL — last place and conflicting saves|
|53|Backup and restore|Partial — [6190fe7 populated PostgreSQL restore](https://github.com/eNyanforh/brightway/actions/runs/52277589126/job/161669754371) matched all rows in four Challenge tables and PlatformNotification, including second-round finals. Hosted object bytes and coordinated recovery pending.|
|54|Jobs|PostgreSQL — shared journey|
|55|Scholarships|PostgreSQL — shared journey|
|56|Phase 1|PostgreSQL — legacy journey|

## Supplemental validation

An isolated rehearsal ran the original main journey on 88 migrations, applied migration 89, and compared complete ordered JSON projections for 40 opportunities, 20 applications, 12 organization memberships, 2 competition members and 39 competition events. All 113 matched. The local S3 journey checked private PDF integrity, correction, revocation and historic project attachment retrieval. The browser test used a synthetic authenticated session and production components. It covered autosave, reload, finalization, SQL reconciliation of three aggregate export values and scoped editor keyboard focus and overflow at 320, 360, 390, 430, 768, 1024, 1280 and 1440. Desktop axe checks apply to the project fieldset only. No physical devices or assistive technology were tested.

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

Prioritize server-side authorization and lifecycle gaps before releasing any listing. Complete exceptional membership replacement, credential verification and feedback, historical rule and document retrieval, roster lock notifications and reliable replay. Verify later-round navigation and reminders after the listing cutoff. Finish offline recovery, upload progress, historical cleanup, revision comparison, reporting, participant communications, full browser coverage, eight-width accessibility checks, large data benchmarks and hosted recovery rehearsal. No Cloudflare credentials or physical device evidence. Use existing processing only for PDFs, supported images and links. Direct Office/video ingestion and public publishing need separate validation. Phase 3 judging, advancement decisions and awards are out of scope.
