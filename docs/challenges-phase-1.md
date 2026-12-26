# Challenges Phase 1

## Scope and lifecycle

The shared Opportunity remains the listing. Structured settings live in details.competition, with validation shared by the editor and Express. Legacy listings without those settings retain their original application flow. A team representative registers one entry. The limit counts entries including drafts, excluding withdrawals. No roster, judge score, winner, payment or credential is produced here. Invitation-only means restricted registration on a discoverable listing. Do not put confidential terms or participant lists in public instructions.

| Operation | Conditions and result |
| --- | --- |
| Create and edit | Organization publishing permission, verified email and MFA. Save incomplete work in a personal versioned buffer. Only draft and paused listings can be edited. |
| Submit for approval | A configured draft or paused challenge becomes pending. Return it to unlock edits. A different primary administrator must publish. Use a staff publisher where an organization has only one administrator. |
| Publish | Valid future deadline. Published before opening, then registration opens, then submissions open where separately configured. Existing entries can submit after registration closes. Saving an application registers it. Direct submission is possible while both windows allow it. |
| Close registration | Manager or coordinator stops new registrations. Reopen before the scheduled cutoff. Existing drafts remain. |
| Pause and resume | Pause hides discovery and stops intake. A manager may edit before resuming. Published form questions and post requirements stay locked. Revisions require fresh consent for pending entries before a reviewer decision. Original submitted snapshots stay intact. |
| Extend | A future later instant on a live listing must still respect every round. For more extensive changes pause and edit. Wall-clock times use IANA zones. Skipped and repeated times are rejected for the supported DST transitions. |
| Close submissions | The deadline stops entry server-side. Manual closure makes this terminal for intake. Pause when a restart is intended. |
| Cancel and archive | Cancel draft, paused or live competitions. Archive closed, cancelled or draft listings with the existing REMOVED status. Preserve submitted entries and history. |
| Future stages | Submission closed → under evaluation → finalists selected → results pending approval → results published → completed. Reserved for later phases. These require frozen entries, assigned judges, quorum, independent approval, resolved disputes and recorded fulfillment respectively. They cannot be invoked through Phase 1 APIs. |

## Authorization

| Actor | Effective scope |
| --- | --- |
| Primary administrator | Host administration, staffing, publication and final application decisions. Cannot approve own submission or authorship. |
| Assigned manager (including staff author until revoked) | Requires ongoing organization publishing permission. Edit and control the assigned challenge. |
| Coordinator | Requires publishing permission. View history, pause, close or reopen registration. |
| Eligibility reviewer | Organization review permission plus challenge assignment. Submitted entries and private files for that challenge, no final decisions on structured competitions. |
| Collaborator | Existing host invitation and response controls only. Acceptance confers no applicant access. |
| Sponsor representative, judge, lead judge, results approver, fulfillment officer | Assignment records only. No submission access, judging, payment or decision authority from these roles. |
| Invited participant | May register on a restricted listing. No access to administration. |
| Participant | Own draft, uploaded evidence, submitted snapshot and revised terms. No internal assignments. |

The API locks the organization and listing and checks expected versions before committing. Stale commands fail with 409. Reload after an interrupted response. Creation has a request key, repeated consent to the same revision is safe and notification keys are unique per recipient. History is append-only while the listing exists. The dashboard reads ten events in descending version order. Load older revisions requests the next page using the exclusive before cursor. Every request rechecks management access. Include history and media in retention and restore plans.

## Routes and delivery

Under /api/v1/organization-workspace/:organizationId the competition-buffer GET and PUT routes recover and update one private new draft per author and organization. GET competitions/:id reads the management panel. POST accepts ASSIGN, REVOKE, REQUEST, RETURN, CLOSE_REGISTRATION, OPEN_REGISTRATION and EXTEND. Existing opportunity routes handle create, pause, publish, close, edit and archive. POST /api/v1/applications/me/:applicationId/competition-consent checks the active revision and application version. Private downloads retain pre-fetch and post-fetch authorization.

The existing in-app notification table receives transactional assignment, collaboration, approval, publication, terms and status notices. A minute sweep uses persisted cutoffs, drafts and bookmarks for 24-hour reminders. Run an API process continuously. Repeated sweeps share database deduplication keys. Monitor failures and delays. No external messaging service is required.

## Local upgrade and rollback

Use Bash at the repository root with a clean checkout of this PR, PostgreSQL client tools and a local database. Stop writers and check both URLs before continuing.

```bash
git fetch origin challenges-phase1
git switch challenges-phase1
git pull --ff-only origin challenges-phase1
export DATABASE_URL=postgresql://localhost:5432/brightway
export DIRECT_URL="$DATABASE_URL"
umask 077
export DUMP="$HOME/brightway-before-challenges-$(date +%Y%m%d-%H%M%S).dump"
pg_dump --format=custom --file="$DUMP" "$DATABASE_URL"
pg_restore --list "$DUMP" >/dev/null
npm ci
cd backend
npx prisma validate
npx prisma migrate status
```

Stop on divergence or unexpected migrations. After confirming the dump and pending list, run from backend.

```bash
npx prisma migrate deploy
npx prisma generate
npx prisma migrate status
```

Migration 20261226130000_competitions follows hiring. It backfills revocable manager assignments for active staff authors with publishing permission. It adds Opportunity control fields, an application consent revision, CompetitionMember, CompetitionBuffer, CompetitionEvent, indexes and a history trigger. A clean migration and upgrade from 07d457c both reached 88. One synthetic marker survived the upgrade. A rollback to writers unaware of competition restrictions can bypass them. Stop writers, restore into a fresh local database and verify data and files against the matching revision before switching connections. Reconcile intervening writes separately.

```bash
createdb -h localhost brightway_before_challenges &&
pg_restore --exit-on-error --no-owner --dbname=postgresql://localhost:5432/brightway_before_challenges "$DUMP"
```

## Acceptance and evidence

Run from backend on a migrated, disposable TEST_DATABASE_URL with Playwright Chromium installed. Use a separate database for each concurrent process.

```bash
node --test test/competition.test.js
node --test test/opportunities.database.test.js
COMPETITION_LIVE=1 HIRING_WIDTH=390 node --test test/opportunities.database.test.js
COMPETITION_LIVE=1 HIRING_WIDTH=1280 node --test test/opportunities.database.test.js
```

The browser harness uses real React, Express, MFA, Prisma and PostgreSQL, a synthetic clock, seeded secondary sessions and in-memory media storage. See backend/test-support/competition-journey.js. Service rows use the same database. The test combines two competitions and an independent approval case. It does not claim a single uninterrupted hosted browser journey.

| Steps | Evidence |
| --- | --- |
| 1 | Fresh password and TOTP login, session cookie and database MFA verification |
| 2–4 | Browser enters a challenge, both participation modes, team bounds and two rounds. Persisted round count checked. |
| 5–6 | Browser sets education and caption requirement. Detail and stored requirement checked. |
| 7–9 | Two prizes, sponsor, cover and collaborator selected. Stored records checked. |
| 10 | Browser assigns a manager. Service checks scoped management and eligibility reviewer access. |
| 11–13 | New browser context recovers the buffer, saves and publishes. Cover preview is present. Manual visual parity review remains. |
| 14–15 | Browser uses Opportunities, the compact component used by Explore and the detail page. Separate desktop shell journey opens Explore, follows Browse all opportunities and clicks through to the correct competition. |
| 16–18 | Paused edit, historical rules and live extension tested through the service. Browser reads revision history. |
| 19 | Browser follows a terms notification to the revised application. Database checks deadline changes, exact cutoff and concurrent reminder deduplication. Hosted delivery remains open. |
| 20–22 | Browser revokes the manager. Service tests immediate denial, reviewer revocation, foreign organization denial and restricted registration. |
| 23 | Concurrent publication and one remaining entry slot each produce a single winner. |
| 24 | Browser pauses and resumes. Browser also stops and restarts registration. |
| 25–26 | Browser closes and archives a published competition and loads older history. Service verifies 14 ordered revisions across two pages and rejects mutation. |

For the desktop application shell, set NODE_ENV=test, DATABASE_URL and DIRECT_URL equal to TEST_DATABASE_URL on an isolated database. Set COMPETITION_SHELL=1 in addition to COMPETITION_LIVE=1. The shell loads the React entry point and Express routes with seeded applicant sessions and test storage. The three scoped axe checks use WCAG 2.0 and 2.1 A and AA tags.

A local ten-read sample of the 14-revision workspace returned an upper middle observation near 13 ms. It excludes browser and network time. Test large rosters and longer histories before rollout. Review hosted storage, international accessibility, all notification links, actual devices and historic organization permissions before release. No launch recommendation.

## Windows local validation and recovery

Use PowerShell 7 in a clean repository with Node 24.22.1, PostgreSQL tools on PATH, local PostgreSQL authentication configured for the current user, and the existing private development backend/.env including the original MFA key. The following example assumes the existing local database is named brightway. Stop local writers first. Review other service credentials in the local configuration for isolation. Do not run this against hosted databases. The PR remains a separate checkout from main.

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if (git status --porcelain) { throw 'Commit or stash local changes first' }
git fetch origin main challenges-phase1
git switch challenges-phase1
git merge --ff-only origin/challenges-phase1
if ((git rev-parse HEAD) -ne (git rev-parse origin/challenges-phase1)) { throw 'Unexpected local commits' }
$env:DATABASE_URL = 'postgresql://localhost:5432/brightway'
$env:DIRECT_URL = $env:DATABASE_URL
$stamp = Get-Date -Format yyyyMMddHHmmss
$dump = Join-Path $HOME "brightway-$stamp.dump"
pg_dump --format=custom --file=$dump --dbname=$env:DATABASE_URL
pg_restore --list $dump | Out-Null
npm ci
Push-Location backend
try {
  npx --no-install prisma validate
  npx --no-install prisma migrate status
} finally { Pop-Location }
```

A pending migration can give a nonzero status. Stop and review the output. For a database current through #196, expect only 20261226130000_competitions. Do not continue on drift, failed migrations or unexpected history. Keep the backup private. After review, in the same session run

```powershell
Push-Location backend
try {
  npx --no-install prisma migrate deploy
  npx --no-install prisma generate
  npx --no-install prisma migrate status
} finally { Pop-Location }
npm run dev:backend
```

In a second terminal at the repository root run

```powershell
npm run dev:frontend
```

For a rollback rehearsal, stop both processes. In the original PowerShell session, restore into a separate new database. Never drop the source. Verify files stored outside PostgreSQL separately. Select the matching pre-upgrade code and isolate writes before reconnecting. Old writers cannot enforce new restrictions.

```powershell
$restore = "brightway_restore_$stamp"
createdb -h localhost -p 5432 $restore
$target = "postgresql://localhost:5432/$restore"
pg_restore --exit-on-error --no-owner --dbname=$target $dump
psql -X -v ON_ERROR_STOP=1 --dbname=$target -c 'SELECT migration_name FROM _prisma_migrations ORDER BY started_at DESC LIMIT 3'
psql -X -v ON_ERROR_STOP=1 --dbname=$target -c 'SELECT count(*) FROM "Opportunity"'
```

The PowerShell procedure is a runbook. CI exercises the dump and restore on Linux. No Windows execution is claimed.

## Audit findings against d3efaaf

Corrective commit 44a425a and the follow-up shell and accessibility tests are on draft PR #197. Use the run links on that PR for the final checked revision. No additional migration was introduced.

| Severity | Change | Evidence |
| --- | --- | --- |
| Medium | Older configuration history was inaccessible after 50 events. Added permission-checked keyset pagination with the existing opportunity and version primary key. | Browser selects an older rule. Database checks the boundary, invalid cursor and revoked manager. |
| Medium | Coordinator and independent approver controls could advertise forbidden commands. Restricted actions now depend on the signed-in member’s effective role. | Service checks returned approval capability for two actors and refuses self-approval. Backend remains authoritative. |
| Medium | Duplicate awards, unnamed category prizes, individual mode with team sizes and zero-duration evaluation windows were accepted. | Shared validation and negative tests. Distinct prizes may still go to the same winner. |
| Low | A reminder could be inserted at the exact registration cutoff. | Exclusive cutoff and concurrent sweep tests. |
| Low | Two dashboard hook dependencies were stale and single recipients used plural text. | Stable item dependencies and singular wording. Other lint warnings concern unrelated modules. |

The initial Node 22 log in [the prior run](https://github.com/eNyanforh/brightway/actions/runs/51957868069) contained 52 skips. All 52 names matched successful tests later in the isolated PostgreSQL invocation. The 77 database total also contains nested tests. Do not add the skipped count to it.

### Measurement conditions

Disposable local PostgreSQL, warm sequential service calls, 40 samples per row, nearest-rank p50 and p95 in milliseconds. A temporary history fixture used 250 revisions with roughly 1,900 description characters per added revision. The management response fell from 188,825 to 37,842 JSON bytes. Timing differences were small. The second fixture directly seeded 1,000 additional synthetic submissions into an archived contest with one existing entry, bypassing intake strictly for read benchmarking. The dashboard and review queries returned 20 rows each. The empty search measured exclusion of an archived result.

| Operation | p50 | p95 |
| --- | ---: | ---: |
| Old 50-event read | 13.32 | 16.35 |
| New 10-event read | 12.70 | 16.01 |
| Workspace with 1,001 entries | 12.23 | 14.88 |
| Applicant review page | 16.83 | 23.28 |
| Organization dashboard | 10.16 | 14.27 |
| Empty discovery search | 3.35 | 5.00 |
| Draft autosave | 8.50 | 10.18 |

### Coverage and release gates

| Requirement | Coverage and remaining evidence |
| --- | --- |
| Studio, structure and rules | Component test exercises every grouped text field and the guide. Browser persists two rounds, eligibility, post requirements and branding across contexts. Test all media variants, crop positions, dropdown combinations and visual preview parity before sign-off. |
| Timeline and lifecycle | Browser and SQL evidence above. Unit cases include Monrovia midnight, Kathmandu, New York and Lord Howe. Approval and cancellation use services. Test staff removal during pending approval and additional races between editing, revocation and closure. |
| Rewards | Typed schema and selected negative tests. Eight currencies supported. Exhaustive per-type, locale and team allocation tests remain open. |
| Authorization | See role table. Isolated organizations, revocation, approval and private access use service tests. No judging, results or payout authority. Test every role through a live session before release. |
| Drafts and consent | Cross-context recovery, stale versions, idempotent create and repeated consent tested. Explicit network interruption, multi-tab recovery and device switching need additional browser coverage. |
| Discovery | Browser route and compact component coverage. Verify global search, organization pages, bookmarks and historic application posts across every visibility state. Invitation-only limits entry. Public listing text and images can be viewed by other members. |
| Notifications | One real inbox destination plus service checks. Sweep uses persisted state and unique delivery keys. Downtime through a deadline forfeits that reminder. Process restart, injected failure, full recipient and destination matrix remain open. |
| Media | Browser uploads use test processing and in-memory storage. Full shell uses a synthetic profile image. Isolated R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_APPLICATION_BUCKET and R2_POST_BUCKET are required for provider validation. Test replacement, invalid files, interruptions, revocation and orphan cleanup there. |
| Accessibility | Chromium emulation and scoped axe assertions. Physical devices, screen readers, slow connections, full-page keyboard and contrast checks remain open. |
| Scale and operations | Synthetic local samples only. Measure sustained concurrent writes, large positive discovery results, worker throughput, transaction time and mobile rendering on staging. |
| Later phases | Team invitations, member consent and roster locking, private round artifacts, advancement, judging and prize fulfillment remain separate from these Phase 1 release gates. |

Recommendation remains hold for independent review and isolated staging. This audit supplies no deployment or merge approval.

## Final release verification for PR #197

This section supersedes the earlier baseline where coverage changed. The PR records the exact tested hash, Actions links and merge disposition. No additional migrations after 20261226130000_competitions. Follow the Windows procedure above for a pre-merge rehearsal. For a merged checkout replace the three Git branch commands with the following and compare against origin/main instead of origin/challenges-phase1.

```powershell
git fetch origin main
git switch main
git merge --ff-only origin/main
if ((git rev-parse HEAD) -ne (git rev-parse origin/main)) { throw 'Unexpected local commits' }
```

### Acceptance register

B denotes React in Chromium with Express, Prisma and PostgreSQL. S denotes a service call with an isolated database. D denotes a database or migration assertion. L denotes local S3 API integration. B uses synthetic clocks and seeded sessions except for the administrator sign-in. The desktop Explore journey uses the full React application. The other journeys use route harnesses. The default CI storage adapter is in memory. The evidence is distributed across multiple contests in backend/test-support/competition-journey.js and backend/test/opportunities.database.test.js.

| Step | Coverage and assertion |
| --- | --- |
| 1 | B/D password, TOTP, MFA session |
| 2 | B create and persist a competition |
| 3 | B individual and team options, minimum and maximum sizes |
| 4 | B/D two named rounds |
| 5 | B education field, participant-facing text. Other eligibility labels tested at component level |
| 6 | S/D original rules and revised terms, B historical display |
| 7 | B/D two prizes, S typed cash and training |
| 8 | B/L logo, background replacement, title image and cover |
| 9 | B invitation, S acceptance and separate decline, D accepted hosts only |
| 10 | B manager, S reviewer and reserved roles |
| 11 | B offline, reconnect, second context and stale tab, S two-day artwork recovery |
| 12 | B partial visual parity. Cover preview and participant guide checked separately |
| 13 | S self-approval denied, disabled staff blocked, independent administrator succeeds |
| 14 | B publish and D published listing |
| 15 | B Explore, Opportunities, profile link and organization filter |
| 16 | B header search, Opportunities filter and matching detail URL |
| 17 | B save and revisit Saved opportunities, S account and host filtering |
| 18 | S legacy application posts and structured registration |
| 19 | S invitation required and checked |
| 20 | S one slot, two concurrent requests, one 409 |
| 21 | S pause, edit and publish with expected versions |
| 22 | B older history pages and D version ordering |
| 23 | S stale consent blocks decision, repeated acceptance is idempotent |
| 24 | S later cutoff and second reminder key |
| 25 | B inbox link to revised terms, D event keys and destinations. Partial across all notification variants |
| 26 | B revoke assignment |
| 27 | S/L management, private file and original creation replay denied after revocation |
| 28 | S publication, edit, close versus extension and duplicate revocation races |
| 29 | B pause and resume |
| 30 | B early registration closure and reopening, S new entry blocked |
| 31 | B close submissions |
| 32 | S cancel separate restricted competition |
| 33 | B archive |
| 34 | D original submission and historical terms preserved |
| 35 | D immutable history rejects updates |
| 36 | D disposable PostgreSQL dump, restore, migration checksum and probe comparison in desktop CI |

### Changes since 259677a

High priority fixes cover rechecking publication requester authority after membership loss and revalidating manager authority on duplicate creation. Medium priority fixes cover private draft artwork after 24 hours, unnecessary version increments on untouched recovered drafts, missing save and host navigation, missing requester notices and wasted discovery reads. Challenge cards include the scheduled phase, participation mode and invitation requirement. Registration authorization is always determined by the server. Restricted listings remain discoverable. Removing a staff member does not unpublish an organization's existing listing.

The registration worker test rolls back an interrupted transaction, runs new Node processes against the same persisted deadlines and checks repeated parallel execution. No late registration reminder is issued at the exact cutoff. Rescheduling the submission deadline creates a separate reminder. The system does not deliver missed reminders after expiration. Staff assignment, revocation, return, publication, host invitations, decisions and applicant status paths use role-scoped routes. The full hosted read/unread, stale link and provider delivery matrix remains a staging check.

### Object storage boundary

The opt-in test uses COMPETITION_LOCAL_S3=1 with the normal post-media and application storage wrappers, AWS SDK, an explicit loopback endpoint on port 45679 and disposable buckets bw-media and bw-files. Start an isolated S3rver 3.7.1 instance with those buckets and its test credentials in the same network namespace. Keep this disposable tool out of application dependencies. Run the database journey as above. Local tests exercise actual PUT, GET and DELETE operations. Image and PDF preprocessing in the journey uses synthetic bytes. The profile avatar adapter is in memory. Do not use production credentials.

For the independent provider check configure the backend only with an isolated 32-hex R2_ACCOUNT_ID, matching R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY, R2_JURISDICTION matching the test account, distinct private R2_BUCKET for photos, R2_POST_BUCKET for artwork and R2_APPLICATION_BUCKET for evidence. Keep identity and message storage separate. Grant object operations only on the test buckets. Leave COMPETITION_LOCAL_S3 unset and use the staging API with actual files. Check replacement, interrupted uploads, provider denial, revocation and restore before release. Failed writes attempt compensating deletion. Replaced bound artwork stays attached for history. Inventory abandoned unbound media separately and reconcile personal draft references before any deletion. No destructive orphan purge was authorized or run.

### Synthetic performance

Temporary fixture on an AMD EPYC 9V74 virtual host, local PostgreSQL, two organizations, 500 extra published challenges, 1,000 additional submitted applications, 1,000 saves and two rounds. A sweep took 19.44 ms in one run. Each service row is 100 calls with nearest-rank milliseconds. Parallel search uses groups of five. Other rows run sequentially. Query counts are Prisma query events including transaction statements. The second sample shared a host with browser testing. No call failed.

| Operation | p50 | p95 | p99 | Queries per call |
| --- | ---: | ---: | ---: | ---: |
| Create | 22.49 | 36.32 | 46.92 | 28 |
| Publish | 19.23 | 25.76 | 32.00 | 35 |
| Autosave | 16.94 | 31.07 | 42.93 | 17 |
| History | 15.03 | 20.55 | 24.40 | 24 |
| Review page | 22.05 | 29.15 | 36.25 | 23 |
| Dashboard | 13.67 | 19.26 | 23.77 | 21 |
| Keyword before | 24.95 | 37.30 | 56.51 | 89 |
| Keyword after | 13.41 | 29.16 | 36.79 | 9 |
| Parallel before | 74.19 | 95.32 | 96.64 | 89 |
| Parallel after | 24.01 | 37.96 | 54.12 | 9 |

A single window query now applies consent, identity and both block directions before counting and taking three previews. History EXPLAIN ANALYZE used CompetitionEvent_pkey for the bounded read. Measurements cover service calls, including database time. Separate lock duration, browser rendering percentiles, sustained concurrent intake, large positive participant preview datasets and real mobile networks still require staging.

### Release boundary

Browser widths exercised across local and CI runs are 320, 360, 390, 430, 768, 1024, 1280 and 1440 CSS pixels. Scoped axe checks include WCAG 2.2 AA tags. The keyboard focus assertion and overflow checks are limited to exercised surfaces. These tests do not certify full WCAG compliance. Physical devices, assistive technology, long-content visual review, session expiry during offline work, provider validation and sustained load remain release checks. No production database, deployment, payment, recurring automation or Phase 2 work is included.
