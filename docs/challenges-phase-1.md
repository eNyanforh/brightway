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

The API locks the organization and listing and checks expected versions before committing. Stale commands fail with 409. Reload after an interrupted response. Creation has a request key, repeated consent to the same revision is safe and notification keys are unique per recipient. History is append-only while the listing exists. The dashboard reads the newest 50 events. Include history and media in retention and restore plans.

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
| 10 | Service assigns a manager, reads scoped management and tests an eligibility reviewer. |
| 11–13 | New browser context recovers the buffer, saves and publishes. Cover preview is present. Manual visual parity review remains. |
| 14–15 | Browser uses Opportunities, the compact component used by Explore and the detail page. Full Explore shell remains untested. |
| 16–18 | Paused edit, historical rules and live extension tested through the service. Browser reads revision history. |
| 19 | Database checks a deadline change and concurrent reminder deduplication. Hosted delivery remains open. |
| 20–22 | Manager and reviewer revocation, foreign organization denial and restricted registration tested through service. |
| 23 | Concurrent publication and one remaining entry slot each produce a single winner. |
| 24 | Browser pauses and resumes. Service also stops and restarts registration. |
| 25–26 | Service closes, archives, verifies 14 revisions and rejects history mutation. |

A local ten-read sample of the 14-revision workspace returned an upper middle observation near 13 ms. It excludes browser and network time. Test large rosters and longer histories before rollout. Review hosted storage, international accessibility, all notification links, actual devices and historic organization permissions before release. No launch recommendation.
