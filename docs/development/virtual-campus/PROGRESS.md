# Agent 4 checkpoint · 2026-12-28

Draft #246 • integration/agent3-campus-245 • main 1cfd5d919ea266fb37a0f43d4b46a7d13522dafa • verified remote archive 939618d66b455462cedcbde8557ab376015e1b4d. This workspace started from GitHub source archives. Local snapshot 4860996 has no remote ancestry. Apply only subsequent patches to the checked remote history. Never force push. Use git log -1 -- docs/development/virtual-campus/PROGRESS.md for the containing milestone.

The 49-commit PR ended with documentation. Branch overview showed 10/10 checks and the PR showed no reviews. No prior worktree was mounted. The 113-file comparison contained term bands, exam sittings and classroom access but no degree assessment implementation or matching tests. Local-only work elsewhere is unknown.

## Assessment service

Added publish-on-create text assessments, append-only attempts, draft and released marks, course result versions and reasoned corrections in the existing degree write transaction. Server closes submissions at equality. Each maximum contributes that many points to the total. Release follows closing. A missing answer can receive zero after closing. Require a registered term, frozen scale and current released marks. Confirm these policies with the institution. No new tasks after the first result. Generic notices and scoped audit IDs exclude answers and scores.

PostgreSQL 19 isolated test, Node 24.24.0, Prisma 7.10.0. Migration deployed. node --test backend/test/campus-foundation.database.test.js passed 13/13 including concurrent attempts, exact deadline, draft privacy, immutable attempts/results and B to A correction. An earlier regression overlapped edits and failed an import. Clean regression pending.

Next implement responsive classroom forms and run browser, quality and database checks. Still open: transcripts, assessment policy acceptance, Grade School and TVET assignment gaps, progression, institutional tuition and sponsor access, full platform and blueprint review, accessibility, recovery and institutional UAT. Preserve production restrictions. For rollback revert application reads/writes and retain all four additive tables. Restore only a verified consistent backup in isolation. Never drop academic history.

## Classroom and acceptance checkpoint

Service milestone a34f516 on the local archive branch. Agent 4 integrated assessment forms into DegreePage, reused the Campus API and added the instructor-to-student journey to tests/campus/campus-live.mjs. The combined CI archive comparison includes all four new tables. The preview router accepts a server clock dependency for deterministic deadline tests. HTTP clients cannot set that clock.

Node 24.24.0 local runs on synthetic data only. npm ci succeeded. Both npm audit checks found zero vulnerabilities. Prisma validate and generate passed. npm test passed 515 with 55 database-dependent skips. npm run test -w frontend passed 524. npm run lint -w frontend reported seven warnings and zero errors. npm run build and smoke syntax passed. npm run test:database -w backend -- --migrate passed 98/98 with zero skips from empty PostgreSQL 19. Replay found no pending migrations across 111 folders. Populated pre-placement upgrade preserved student and scoped dashboard. Local Chromium override used because system launcher had no executable. Campus activation and workspace passed 14/14, combined real API passed 2/2 including mobile and desktop, axe, private draft, release, result and viewport checks. These runs do not establish physical-device or hosted acceptance.

Remote PR remained at 939618d on recheck. Inspected 55 open titles and 250 active branch names. No other assessment candidate identified. The GitHub connection is enabled but repository methods are absent in this session. gh is unsigned and direct Git HTTPS failed TLS verification. Recheck the remote before applying local work. Next verify publication of this checkpoint to #246, then implement an authorized personal transcript using the latest official result per enrollment with revision history. Keep closed-term records available only under an explicit record-read policy. Continue the outstanding matrix in ACCEPTANCE.md. No production access, merge or rollout.

## Personal record checkpoint

Agent 4 added the current official grade and prior revisions to My academic record after local classroom commit 0c2e2f1. The dashboard reads only active enrollments for its own active learner, without a term-open filter. No draft marks, staff correction notes, or prior-credit guesses are projected. This is a personal record view. It does not issue an authenticated transcript or assign semester GPA. Tests verify another learner and a staff-only account cannot read the transcript, the student sees A after a B, and earlier versions remain distinct.

Both Chromium journeys passed again with the dashboard record step. Degree journeys unit file passed 7/7. PostgreSQL 19 physical recovery used a stopped, synthetic browser cluster archived and extracted to a new directory, then two loopback ports. All 134 ordered rows matched across DegreeStudent (4), DegreeEnrollment (2), DegreeAttendance (4), DegreeProgress (2), DegreeResource (2), DegreeTask (2), DegreeAttempt (2), DegreeMark (4), DegreeResult (2) and VirtualCampusAudit (110). This does not cover external file bytes. CI logical archive restore and supported PostgreSQL 16 still require remote verification.

Node 22.24.0 supplemental run passed 515 backend tests (55 skips), 524 frontend and 98 database tests with zero SQL skips. Build passed with seven lint warnings and no errors. This run began before the transcript additions. Rely on the latest Node 24 rerun below for current coverage. Neither runtime exactly matches the hosted matrix patch versions.

Next integration action: fetch the real PR head and compare with 939618d66b455462cedcbde8557ab376015e1b4d. Apply only commits after 4860996, verify diff and run CI. Never push the archive root as remote history. Next feature: extend existing Grade School assessment and offering permissions for learner-visible published instructions and immutable submissions, preserving existing weighted reports and private draft visibility. See ACCEPTANCE.md for gaps and limitations.

## Verified candidate 08d87c96fa6cc8c8cf1d02b893d951ec10f2087c

Final Node 24.24.0 run on this source tree: 515 backend passes, 55 database-dependent skips, 525 frontend passes across 65 files, 98 PostgreSQL passes across 42 integration files with zero skips, seven lint warnings with no errors, build passed. Desktop and mobile classroom journeys passed after the personal record change. The three implementation commits replayed on a fresh archive at 939618d with identical Git tree df80f9c9653a87218550387628f98acab96c2a60. This final checkpoint is documentation only. GitHub publishing and remote verification remain blocked. Preserve local patches until the remote history is confirmed.

## GitHub recovery and Grade School · 28 December 2026

Agent 4 verified GitHub push access and fast-forwarded draft #246 on integration/agent3-campus-245 from 939618d to fd55f8d0a5bb4446e8015ee2982037e1b64bc2ea. Earlier publication blockers are resolved. The archive-local milestones a34f516, 0c2e2f1, 08d87c9 and fd8691e correspond to remote 78f2417, 4d40425, ac5e320 and fd55f8d. Every Git tree matched. Never replay that patch again. Seven workflows started. The Campus PostgreSQL and combined journeys passed, including the archive comparisons. No release approval.

Grade School now publishes optional written work through the existing assessment form and roster. Students can submit through My Campus. Deadline enforcement, elective membership, registration billing, active status and institutional checks are server-side. The gradebook accepts scoring after the deadline and releases feedback with final scores. No raw answers in notifications, guardian reports or audits. The additive migration leaves existing assessments unchanged. Preserve the new records on application rollback.

Local results: grade-school.database.test.js 9/9, grade-school-flow and campus-report-revocation 19/19, lint zero errors and seven existing warnings, combined Chromium desktop and mobile 2/2 with live My Campus answer and staff retrieval. Regression fixtures select the correct assessment ID and verify the revised weighted average after the added score. Next implement TVET learner work under current intake, instructor and enrollment permissions while preserving competency retakes. Recheck full CI and the remaining matrix.
