# Jobs and Scholarship release review

Base [8cff9aa](https://github.com/eNyanforh/brightway/commit/8cff9aac62e822df12bba90e0194a93fcbde77f0). [PR 200](https://github.com/eNyanforh/brightway/pull/200) records the candidate, GitHub Actions, any corrected failures and the release decision. No production access, schema change, new worker, deployment or scheduled task. Staging must use disposable accounts, storage and databases.

## Evidence by workflow

See [all 46 Jobs steps](opportunities-status.md#jobs-acceptance-matrix). Browser means React, Express, Prisma and isolated PostgreSQL using Chromium. Most cases mount production components in a test router with seeded sessions. Explicit MFA visits use the password and TOTP routes. Shell visits boot the application entry point with a synthetic authenticated session. A seeded session is not a hosted sign-in. Journeys span multiple records and users. Service assertions use PostgreSQL unless identified as unit tests.

| Jobs area | Steps | What the evidence establishes |
| --- | --- | --- |
| Sign-in, studio and discovery | 1–8 | Integrated MFA, creation, filtering and saved search. Manual preview parity remains partial. |
| Application and review | 9–18 | Five browser-created submissions, PDF processing, draft recovery, screening and role change. Real R2 and complete team setup through UI remain partial. |
| Interviews and assessment | 19–27 | Integrated rescheduling, panel scoring, corrections, comparison and reserve. External meeting availability remains outside BrightWay. |
| Offers, hiring and closure | 28–41 | PDF, revision, retry, acceptance, decline, reserve promotion and closure in Chromium. Expiry and capacity have database checks. Complex script shaping and sustained worker recovery remain open. |
| Notices, reporting and privacy | 42–46 | Application routes, targeted case, scoped reports, CSV, timeline, denied access after revocation. Hosted and physical device checks remain partial. |

## Scholarship acceptance

Permanent evidence is in [the database journey](../backend/test/opportunities.database.test.js), [the browser harness](../backend/test-support/scholarship-live.js), [award tests](../backend/test/scholarship-awards.test.js) and [selection tests](../backend/test/scholarship-selection.test.js). Browser results require SCHOLARSHIP_LIVE. The real shell subset runs in the 1280px job. Release claims depend on the final PR checks.

| Step | Evidence | Result and scope |
| --- | --- | --- |
| 1 Organization authentication | Partial | Shared administrator login with MFA. Scholarship studio uses seeded membership. |
| 2 Creation | Browser | Seven-step research scholarship with supporting documents. |
| 3 Draft | Browser | Wait for PUT, verify author isolation, clear session storage and reload from server. |
| 4 Publication | Browser | Published fixed award and two required questions checked in PostgreSQL. |
| 5 Discovery | PostgreSQL | Search by type and title as a different account. Hosted filters remain open. |
| 6 Eligibility | Browser and PostgreSQL | Required failure rejected, preferred unmet declaration retained. |
| 7 Evidence | Partial | Generated academic PDF through the worker, invalid file rejection, lost response cleanup and private HTTP read. Object storage is in memory in CI. |
| 8 Submission | Browser | Consent, persisted screening and submitted status. |
| 9 Assignment | PostgreSQL | Committee, assignment notice and unauthorized changes. |
| 10 Screening | Browser | Assigned reviewer opens the linked record and checks criteria. |
| 11 Independent scores | PostgreSQL | Reviewer and administrator scores, assessment history and access. |
| 12 Shortlisting | PostgreSQL | Recommendation and decision gates. |
| 13 Interview | Browser | Administrator schedules. Reschedule, cancellation and stale version checked separately. |
| 14 Attendance confirmation | Browser and PostgreSQL | Applicant follows notification and confirms before start. Competing confirmations have one winner. Replacement invitation resets confirmation. |
| 15 Interview assessment | Browser | Administrator final score of 87, premature action denied, notes private. |
| 16 Selection | PostgreSQL | Competing decisions for one award. |
| 17 Waitlist | PostgreSQL | Waiting stage and ranking filter. |
| 18 Letter | PostgreSQL | Stored terms and letter at issuance. Scholarship letters are text. |
| 19 Acceptance | Browser | Promoted applicant accepts. |
| 20 Rejection | Browser | First offer declined. Conflicting response rejected. |
| 21 Expiration | Blocked | [Existing policy](scholarship-awards.md#api-and-integrity) excludes automatic expiry. No approved deadline, legacy treatment or capacity release policy. Jobs expiry does not apply. |
| 22 Promotion | Browser | Administrator filters the waitlist and selects a replacement. |
| 23 Confirmation | Browser | Administrator confirms after acceptance. |
| 24 Capacity | Browser and PostgreSQL | One place released on decline and one confirmed. |
| 25 Closure | PostgreSQL | Close intake and re-read confirmed history. |
| 26 Notifications | Partial | Invitation link through shell, review link, recipient and deduplication checks. Exhaustive unavailable destinations and hosted delivery outstanding. |
| 27 Reports | Browser | Filtered ranking and full award aggregate CSV. Counts, remaining places and score checked. |
| 28 History | PostgreSQL | Response and confirmation events, immutable letter, invalid score rejected. Full operational retention review remains open. |

## Permissions and failure recovery

Staff alerts previously landed on the queue. New links use review, vacancy, hiringJob or hiring query parameters. They contain IDs only. Review requests still check application scope. Hiring lookups apply the assignment and panel or approval predicates before pagination and suppress aggregates for a targeted request. Removing a reviewer or panelist prevents a fresh read. Historical queue links still work. Applicant links stay under /applications. Existing reminders, deduplication keys and inbox history remain in place.

POST /api/v1/applications/me/:applicationId/interview-confirmation takes expectedVersion. The owner, opportunity, time, version and active shortlist are checked inside the transaction. Confirmation updates the invitation, application history, audit and primary administrator notification. Cancellation and replacement invalidate the old invitation. No automatic rejection or attendance assumption.

Report exports make a new permission-checked request. Jobs uses applied filters. Scholarships exports the whole selected scholarship, independent of the ranking stage filter. Fixed labels and numeric metrics, percentages or a missing marker are the only exported values. Downloads already saved on a user device cannot be revoked.

## Storage and staging

[PR 198](https://github.com/eNyanforh/brightway/pull/198) exercised CV replacement on a loopback S3-compatible service. This is independent evidence for the application storage wrapper only. CI uses memory storage. Jobs offer PDFs live in PostgreSQL. Scholarship offer text is part of the application. Actual R2, retention, storage recovery and physical devices remain deployment gates.

For provider validation set these backend environment variables in an isolated staging secret store. Use a separate Cloudflare test account with distinct private buckets, no public domain or public development URL, and an object read/write key limited to the test buckets. Never use live keys or print credentials.

| Variable | Isolated value |
| --- | --- |
| R2_ACCOUNT_ID | Test account's 32 hexadecimal characters |
| R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY | Test S3 credentials from that account |
| R2_JURISDICTION | default for ordinary buckets, otherwise the matching jurisdiction |
| R2_APPLICATION_BUCKET | bw-test-applications |
| R2_BUCKET | bw-test-photos |
| R2_IDENTITY_BUCKET | bw-test-identity |
| R2_POST_BUCKET | bw-test-posts |
| R2_MESSAGE_BUCKET | bw-test-messages |

The SDK derives the endpoint from account and jurisdiction with region auto. Use the staging application, not the CI adapter. Upload a synthetic valid PDF, compare downloaded bytes, replace the draft and check the old key disappears. Test denial as another tenant, after removal and during a download. Verify invalid files and interrupted writes leave no file record. Keep submitted evidence available across closure. Reconcile unreferenced test keys against database metadata before any cleanup. Automatic cleanup after a failed compensating delete is unverified.

## Windows PowerShell development update

Use a clean checkout, stopped local writers and existing local development configuration. Commands assume a local PostgreSQL role postgres, database brightway, port 5432 and libpq password file if authentication requires it. Use a URL-encoded password in the local Prisma URL if needed. Keep dumps private and outside Git. Run each block separately from the repository root and stop on errors.

```powershell
if (git status --porcelain) { throw "Save local work before updating" }
git fetch origin
if ($LASTEXITCODE) { throw "Fetch failed" }
git switch main
if ($LASTEXITCODE) { throw "Checkout failed" }
git pull --ff-only origin main
if ($LASTEXITCODE) { throw "Update failed" }
$env:PGHOST = '127.0.0.1'
$env:PGUSER = 'postgres'
$env:PGPORT = '5432'
$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:5432/brightway'
$env:DIRECT_URL = $env:DATABASE_URL
$stamp = Get-Date -Format 'yyyyMMddHHmmss'
$dump = Join-Path $HOME "brightway-$stamp.dump"
pg_dump -Fc -f $dump -d brightway
if ($LASTEXITCODE) { throw "Backup failed" }
pg_restore --list $dump | Out-Null
if ($LASTEXITCODE) { throw "Unreadable backup" }
npm ci
if ($LASTEXITCODE) { throw "Installation failed" }
Push-Location backend
try {
  npx --no-install prisma validate
  if ($LASTEXITCODE) { throw "Invalid schema" }
  npx --no-install prisma migrate status
} finally { Pop-Location }
```

Review pending migrations before the next block. Stop on divergence, failed history or unexpected targets. Prisma reads DIRECT_URL for migrations. This change adds none. The baseline has 88 migrations through 20261226130000_competitions.

```powershell
Push-Location backend
try {
  npx --no-install prisma migrate deploy
  if ($LASTEXITCODE) { throw "Migration failed" }
  npx --no-install prisma generate
  if ($LASTEXITCODE) { throw "Client generation failed" }
  npx --no-install prisma migrate status
  if ($LASTEXITCODE) { throw "Check migration history" }
} finally { Pop-Location }
npm run dev:backend
```

In a second terminal at the root run `npm run dev:frontend`. To verify recovery in the original session, stop the local backend and run the following. Never restore over an existing database.

```powershell
$recovery = "brightway_restore_$stamp"
createdb -T template0 $recovery
if ($LASTEXITCODE) { throw "Recovery database creation failed" }
pg_restore --no-owner --exit-on-error -d $recovery $dump
if ($LASTEXITCODE) { throw "Recovery failed" }
psql -X -v ON_ERROR_STOP=1 -d $recovery -c 'SELECT count(*) FROM _prisma_migrations'
psql -X -v ON_ERROR_STOP=1 -d $recovery -c 'SELECT count(*) FROM "OpportunityApplication"'
```

Compare migration checksums, synthetic application counts, staff permissions and offer histories with the backup point. PostgreSQL dumps do not include object storage. Roll back the application by reverting the corrective commit on a reviewed branch. Preserve existing rows, including attendance timestamps. No down migration or database reset is needed.

## Measured performance and accessibility

[Baseline probe on ef0e0c3](https://github.com/eNyanforh/brightway/actions/runs/52095575519/job/161084254667) ran on an Ubuntu GitHub runner with four logical CPUs and 16,759,283,712 bytes of memory, Node 24.22.1 and PostgreSQL 16. It added 1,000 synthetic identities, 1,000 rows each to a job and scholarship and 1,000 inbox notices. The job already had two submitted applications. The scholarship also retained the earlier award journey. Each series used 100 successful service reads as the same administrator. No request failures. Latencies include authorization and database work, excluding browser rendering and WAN latency. Query counts use Prisma events.

| Read | Parallel requests | Queries per read | p50 ms | p95 ms | p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hiring list and summary | 1 | 32 | 17.39 | 21.80 | 44.47 |
| Hiring list and summary | 4 | 32 | 70.35 | 107.67 | 122.21 |
| Scholarship dashboard | 1 | 22 | 9.88 | 12.91 | 29.74 |
| Scholarship dashboard | 4 | 22 | 41.72 | 63.22 | 80.59 |
| Inbox | 1 | 4 | 3.25 | 3.72 | 3.98 |
| Inbox | 4 | 4 | 5.94 | 9.60 | 26.23 |

These are short synthetic series. p99 has very few tail observations. No query rewrite or optimization claim follows from these samples. The [prior large-list comparison](jobs-audit-194.md#local-service-measurements) used different data. Sustained mixed traffic, worker backlog, provider latency, failure recovery under load and multiple concurrent organizations remain to measure.

The same browser job verified keyboard focus on the two export buttons and document width at 320, 360, 390, 430, 768, 1024, 1280 and 1440 CSS pixels. Scoped axe checks at desktop width reported no violations under the selected WCAG tags. These checks cover the two report regions. Full keyboard paths, all forms and dialogs, physical devices, screen readers, slow networks and whole-product WCAG conformance remain partial.

## Release decision

Suitable for isolated staging after candidate checks. Hold production. In addition to the external gates above, an owner decision is needed on Scholarship response deadlines, treatment of historical offers and whether an expired offer automatically releases capacity. An application deadline is not an offer deadline. Do not silently expire a previously issued award. Earlier worker outage evidence is documented in [PR 196](https://github.com/eNyanforh/brightway/pull/196). The current workflow restores a logical backup in a separate PostgreSQL database and compares a marker and migration history. It does not rehearse hosted object recovery or all disaster scenarios.
