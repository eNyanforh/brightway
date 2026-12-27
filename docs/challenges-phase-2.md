# Challenge registration and submission — draft

Base 89d6b58. No deployment or merge approval. This branch is an incremental implementation, unsuitable for launch.

## Boundary

In Competition settings opt into separate registration before publication. Existing opportunities retain the Phase 1 OpportunityApplication and post flow. The workflow selection locks at publication. The old application endpoint rejects opted-in registrations. New entries have their own dashboard in My Applications. They never populate public facepiles or expose a public project by default.

The authenticated opportunities router accepts GET and POST under /opportunities/:id/entries and its /organization-workspace/:organizationId prefix. File download uses /files/:fileId. Participants upload to /files. GET /challenge-entries lists the current account's entries and invitations. Scope checks run again after reads of private object bytes. Generic account and organization rate limits apply. R2 must use an independent private application bucket. See [isolated provider settings](jobs-scholarship-release.md#storage-and-staging).

## State and scope

- CREATE reserves one place, including for a draft or incomplete team. At capacity the entry becomes WAITLIST. Manual promotion returns it to DRAFT when space is available. No automatic promotion or implied entitlement. Entries sort by createdAt then ID.
- DRAFT or RETURNED → PENDING requires leader confirmation, member declarations and valid team size. Pending invitations close. Staff may return for correction, approve or reject. APPROVED permits round one during the submission window. Authorized disqualification, rejection and withdrawal release places. Terminal entries preserve history.
- A partial unique index enforces one ACTIVE seat per challenge and account, including leaders. The opportunity lock serializes capacity and roster changes. Every mutation checks the competition and entry versions. Stale writes return conflict. Reload before resubmitting an uncertain command. No transparent replay of committed responses yet.
- Leaders invite exact existing usernames and manage unlocked draft rosters. Everyone accepts and declares independently. Other members do not receive personal evidence. A member edits a shared project, but only a leader finalizes it. Acceptance and changes stop at registration closure. No exceptional changes yet.
- A primary administrator or challenge manager with current management permission can assign an eligibility reviewer, promote and decide. A reviewer also needs current application review permission and an individual assignment. Authenticated staff operations use organization checks and MFA. No judging or award permissions. Check coordinator visibility and narrow permissions further before release.
- Each action appends a ChallengeChange keyed by entry and version. SUBMIT stores project fields, post references, attachment IDs, leader, roster, member declarations and competition terms. Revision never overwrites an earlier final event. History UI currently shows 30 events. Private objects use opaque IDs and SHA-256 byte checks. Historical downloads and cleanup reconciliation remain open.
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
|1|Administrator MFA|Partial — shared authentication journey|
|2|Multi-round publication|PostgreSQL|
|3|Both participation modes|PostgreSQL|
|4|Eligibility settings|Partial — existing free-text requirements|
|5|Submission settings|Partial — round instructions, questions, post types|
|6|Explore|Partial — Phase 1 shell only|
|7|Individual registration|Browser — full capacity waitlist route|
|8|Draft recovery|Browser — save and reload|
|9|Supporting evidence|Local S3 — PDF and byte comparison|
|10|Individual submission of registration|Partial|
|11|Create team|PostgreSQL|
|12|Invite multiple members|PostgreSQL|
|13|Accept|PostgreSQL|
|14|Decline|PostgreSQL|
|15|Replace member|Partial|
|16|Member consent|PostgreSQL|
|17|Team eligibility|Partial — size and consent|
|18|Duplicate participation|PostgreSQL|
|19|Team registration|PostgreSQL|
|20|Reviewer assignment|PostgreSQL|
|21|Return for correction|PostgreSQL|
|22|Corrected evidence|Partial — redeclaration|
|23|Approval|PostgreSQL|
|24|Rejection|Partial|
|25|Capacity|PostgreSQL|
|26|Waitlist|Browser|
|27|Approved withdrawal|Partial — draft release tested|
|28|Promotion|PostgreSQL|
|29|Roster lock|Partial|
|30|Unauthorized roster change|Partial|
|31|Submission opening|Partial|
|32|Individual project draft|Partial|
|33|Team project draft|PostgreSQL|
|34|Documents and images|Partial — evidence PDF|
|35|Repository and demo URLs|Partial|
|36|Project recovery|Partial|
|37|Concurrent editing|PostgreSQL|
|38|Originality and AI|Partial — leader consent and disclosure|
|39|Individual final project|Partial|
|40|Team final project|PostgreSQL|
|41|Immutable snapshots|PostgreSQL — prior final preserved after revision|
|42|Revision|PostgreSQL|
|43|History|PostgreSQL|
|44|Submission deadlines|Partial|
|45|Future rounds|Partial — closed until qualification records are implemented|
|46|Cross-organization|PostgreSQL|
|47|Cross-team|Partial — unrelated participant and team member denied evidence|
|48|Reviewer removal|PostgreSQL — next document request denied|
|49|Notifications and MFA|Partial — redirect allowlist|
|50|Reports and exports|Partial — held count reconciled|
|51|Withdrawal and history|PostgreSQL — withdrawal, event versions|
|52|Concurrency|PostgreSQL — last place and conflicting saves|
|53|Backup and restore|Partial — CI checks migration history and marker|
|54|Jobs|PostgreSQL — shared journey|
|55|Scholarships|PostgreSQL — shared journey|
|56|Phase 1|PostgreSQL — legacy journey|

## Continuation

Prioritize server-side authorization and lifecycle gaps before releasing any listing. Complete controlled roster exceptions, contributor consent, team-wide evidence, structured eligibility and verification feedback, promotion ordering, historical rule and document retrieval, roster lock notifications and reliable replay. Add explicit qualification records before later rounds. Finish offline recovery, upload progress, historical cleanup, revision comparison, reporting, participant communications, full browser coverage, eight-width accessibility checks, large data benchmarks and populated upgrade rehearsal. No Cloudflare credentials or physical device evidence. Use existing processing only for PDFs, supported images and links. Direct Office/video ingestion and public publishing need separate validation. Phase 3 judging, advancement decisions and awards are out of scope.
