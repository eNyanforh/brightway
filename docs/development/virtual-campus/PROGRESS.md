# Agent 5 · sole developer · 28 December 2026

Owner transferred all frozen MVP workstreams from Agent 4 on draft #246, integration/agent3-campus-245 at b34e02e810dc076aaa9a46e1316531cbe89be6be. Earlier assignments below are historical. No merge, deployment, production access, paid provisioning or live payments.

Seven passing workflows confirmed on that parent including restored-data checks and pinned rollback. At 0d9de1afa4daef47cb6346c11cb7607f5bb39274 the staged workload and emulated browser probes passed execution. Three read targets missed at stress. See [readiness report](../../governance/AGENT5_READINESS.md) for changed areas, role mapping and exact baseline. At 42bd04e3ccb6564e44f09deba7fb2db94bec9168, 110 SQL tests passed twice without skips, including restricted grants and implicit membership events. The pilot passed four stages and 24 registration attempts reconciled to 12 placements and charges. The combined desktop case failed on a route.fetch connection reset. Successor changes tests/campus/campus-live.mjs, backend/test/{tvet,campus-foundation}.database.test.js and governance evidence. Verify npm run test:browser --workspace frontend -- campus-live.spec.mjs in the combined workflow and inspect the pilot, sponsor privacy, revoked finance rights and all recovery steps. The [PR](https://github.com/eNyanforh/brightway/pull/246) holds exact successor results. If all seven pass, keep the draft closed to promotion and collect B–D evidence in the report. No external actions authorized. Check the PR for exact subsequent revisions and pending gates.

### Agent 4 · rollback compatibility · 28 December 2026

At 070d0dd61d12291346410323de56f7e49c983efa, [combined job](https://github.com/eNyanforh/brightway/actions/runs/52385262199/job/162035763327) passed six browser cases and the restored manifest comparisons, then failed schema equality at line 40. [SQL job](https://github.com/eNyanforh/brightway/actions/runs/52385262297/job/162035763975) passed 110/110 twice with zero skips. S14.03 retains scoped browser credit. No new row closed. Verify the successor and its rollback probe on draft #246.

The previous application stays pinned at 7f99c6344ecef146e4696d331e79366ac7acc974. Only PeopleDismissal and its two relations differ in the schema. The combined workflow pins both schema digests and compares lockfiles. Generate the prior client for the read-only probe, then regenerate the current client for private file restoration. Both schema checks and both generation commands passed locally. D14 instructions in ROLE_CASES.md and campus-higher-education.md now align with the engine-specific register permission.

S14.07 · On 070d0dd a local production bundle with loopback API and synthetic providers passed signup and publication twice. Single desktop sample (40 ms, 20/5 Mbps) and emulated Pixel 7 (150 ms, 3/1 Mbps, 3x CPU slowdown) in Chromium. Signup ready 462/1720 ms, Explore controls 410/1561 ms, publication confirmation 257/361 ms, post after reload 587/2286 ms. These are individual observations. S13.06 · Temporary isolated PostgreSQL observers recorded timestamped writes across 12 audit tables in the database suite. An additional organization rejection probe confirmed actor, version, time, state change and no organization created. Neither observation closes the full action inventory.

# Agent 4 · 28 December 2026 · draft #246

At 1790f41102539f14b913bf46a0d59877a8afbf4e all seven passed. Combined 52383525163 passed six desktop/mobile cases including signup, verification, admission, Event and Campus paths. Other runs were BrightWay 52383525138, PostgreSQL 52383525167, Management 52383525118, Campus browser 52383525149, Jobs 52383525117 and private package 52383525160. Earlier combined 52381836950 on 4006cb4 was canceled during Chromium installation. Its six successes were not counted on this SHA.

Follow-up to that checkpoint, code tree 96b418789d089d031759dcf0b8db9f5417b36ad4 (documentation excluded from the delta). Master §12 requires dismissal filtering. Migration 20261228231000_people_dismissal, recommendations services, authenticated routes and PeopleSuggestions.jsx store per-viewer exclusions by account ID. Existing scoring, network rules and the 30/minute budget remain. S13.06 staging preflight checks active history guards per table and function. Local restricted-role positive preflight passed in a rolled-back transaction. The negative test runs only in disposable CI.

Local verification used Node 24 and isolated PostgreSQL 16. npm run test:database --workspace backend -- --migrate passed 109, with one CI-only runtime role skip. A prior manual-identity cleanup run against reused browser fixtures counted four extra objects. The fresh suite passed without changing that assertion. Subsequent targeted reruns on the updated files passed manual-identity-review, profile-photo-review, organization-request-changes and organization-staff. node --test --test-concurrency=1 test/network.{database,http}.test.js passed nine. npm test --workspace frontend -- account-context-switcher organization-staff-flow campus-staff-entry organizations-flow passed 42. Playwright opportunities.spec.mjs and people-suggestions.spec.mjs passed 26. A local-only signup harness ran the updated profile-journey.js and signup-publication.mjs assertions in both layouts with synthetic providers. Keep CI-only guards in the repository.

S14.07 · node backend/test-support/pilot-workload.mjs against a fresh migrated loopback brightway_pilot_test, only TEST_DATABASE_URL set. Disposable database required per run. Synthetic population of 1,000 accounts, 10,000 organization posts, 20,000 initial messages in ten threads and 500 pre-registrations at three Grade Schools. Ten simultaneous operations, ten measured rounds after warmup. Roster reads share three authorized administrators. Proposed comparison points of 750 ms reads and 1,500 ms sends are unapproved.

| Service | Median ms | p95 ms | Max ms |
|---|---:|---:|---:|
| Explore | 143 | 172 | 187 |
| People search | 140 | 163 | 167 |
| Message thread | 39 | 46 | 48 |
| Registration list | 55 | 65 | 67 |
| Message send | 49 | 57 | 60 |

These timings exclude HTTP, device rendering, storage, real network delay, sustained mixed traffic, TVET and Degree scale. They do not establish pilot capacity. Collect approved workload distributions and network profiles and compare real devices before closing S14.07.

# Agent 4 · scoped enrollment and cross-product acceptance

D14 / S14.01 · migration 20261228230000_scoped_registrars adds engine-specific register eligibility without automatic grants. Existing non-primary School and TVET staff require an explicit grant from the primary administrator. See campus-permissions.js, student-invitations.js, both academic services, workspace components, ROLE_CASES.md and registrar-boundary.js. Academic setup, teaching, progression changes, certification and billing remain separate. On local tree f6a6062b480fddf5195e9da69dce1f1285a1e164 after prisma migrate deploy, node --test --test-concurrency=1 test/{campus-foundation,grade-school,tvet}.database.test.js passed 39/39 on isolated PostgreSQL 16. npm test --workspace frontend -- campus grade-school tvet passed 72/72. Scoped backend unit run passed 22 with four database-only skips.

S14.03 · signup-publication.mjs and organization-journey.mjs passed both layouts via local Playwright Chromium with a temporary loopback-only database harness. The committed runner still requires isolated Actions. Organization assignment, findings, approval, program, admission cycle and Event publication and decisions use HTTP. Applicant uses browser forms. Management sessions, MFA state and organization profile are fixtures. Independent workflows and institutional evidence remain required. S06.05 and S06.06 are reconciled in MVP_REQUIREMENTS.md against 4006cb4.

# Agent 4 · HTTP acceptance repair

S01.08 / S14.03 · [Job 162015903610](https://github.com/eNyanforh/brightway/actions/runs/52379442407/job/162015903610) at 9edeaad4221f12520d6160588e5c19aecffe5abe passed five cases but mobile failed on a late route.fulfill after route.fetch. Only tests/acceptance/signup-publication.mjs and three documents changed since 504bb99. Use the existing Vite proxy for real routes and inspect browser responses. No new verification credit.

# Agent 3 · real signup routes

At 504bb99f71b5925c0e811fc27eb95ed4f27ae2df, BrightWay checks 52377779888 passed Node 22.23.3 and 24.22.1 with 523 backend passes, 59 database-only skips, 534 frontend passes, zero React lint warnings, build, Prisma, audits and 109 database passes per runtime. Fresh and restored suites each passed 109 with no skips in 52377779875. Discovery and live stream reconnect/revocation passed. Combined 52377779850 passed six journeys and recovery probes. Campus browser 52377779847 passed 14. Jobs 52377779859 passed all three widths. Private package 52377779856 passed. Management browser 52377779861 passed 204 with ten layout exclusions. All seven passed. See PR body for exact latest runs.

S01.08 and S14.03 follow-up in tests/acceptance/signup-publication.mjs routes browser requests to the existing Express handlers for photo draft, email confirmation, registration, login, profile reads, Explore and publishing. Check actual session cookies, 403 before approval, 201 publication through the authenticated browser and 401 after expiry. Reviewer and profile writes remain service operations. Mail, media processing, object storage and unrelated shell calls remain synthetic. No claim of hosted acceptance. Four additional evidence rows reconciled in docs/governance/MVP_REQUIREMENTS.md. No change to the frozen denominator.

# Agent 3 · HTTP discovery and reconnect

At 6e734b87ab8d121b33ef8ed2433fc0b7fc097e5f, Campus PostgreSQL 52377026243 passed 109 twice and the populated upgrade preserved the reviewer capability, staff version, historical action and student. Mixed-role Degree registration revocation passed. The Node 24 frontend suite passed 534 but lint failed in BrightWay 52377026265 and Campus browser 52377026268. The access-loss callback belonged in SchoolStudents, not AcceptedAdmissionPicker. Earlier results remain historical.

Next revision fixes the callback scope. S07.02, S14.03 and S14.05 now exercise a loopback Express server, real synthetic session cookies and PostgreSQL in backend/test/learning.database.test.js, backend/test-support/global-journey.js and discovery-stream.js. Cover discovery, typing, disconnect, reconnect and bilateral block, including stale stream and conversation URLs. In backend/src/modules/messaging/messaging.routes.js reserve tab capacity before asynchronous authorization and release on failure or disconnect. Regression in backend/test/messaging.routes.test.js. Verify these claims in fresh and restored runs before credit. Check all seven workflows including management browser. No changes to the release gates.

# Agent 3 · stabilization and D14

At aa47a7b3c86d5e5ec6cf65257ac583687a7597c9, Node 22.23.3 and 24.22.1 (52375579572) each passed 522 backend, 533 frontend and 108 PostgreSQL tests. The 59 backend skips require a database and the dedicated run had zero skips. Prisma, build and audits passed. Campus PostgreSQL 52375579614 verified the 13 schema-local triggers, restricted role preflight, fresh and restored 108/108 each, populated student upgrade. No migration changed. No hosted recovery or application rollback sign-off.

Combined 52375579752 passed 6/6 including signup and TVET. The owner had one request left before Degree approval in both layouts. The fixture waits for the advertised reset (41 and 43 seconds) before the read, decision and refresh. No production limiter or timeout changes. Campus browser 52375579594 passed 14. Jobs 52375579608 passed at 390, 768 and 1280. Private package 52375579678 passed.

Management browser 52375579747 passed 204. All 10 layout skips ran on the complementary viewport. All seven workflows passed at this checkpoint.

Next delta for S14.01, DG, S01.08, S14.03, S14.06 and S14.07 requires its own runs. Separate Degree registration from academic management in degree.service.js and DegreePage.jsx. Verify grant revocation via campus-foundation.database.test.js and degree-journeys.test.jsx, check mixed role reads, password login and expiry in signup-publication.mjs, and preserve pre-upgrade staff capabilities and ManagementAction history in campus-upgrade.mjs. Correct effect dependencies, stale access callbacks and focus cleanup in AcademicReport, SchoolStudents, TvetLearners, PersonalPostComposer, PostManageMenu and PostsPanel. Explore's 10 explicit layout filters are eight desktop-only tests and two mobile-only tests. Confirm opposite-layout execution each run. Keep 19 institutional cases pending.

# Agent 3 · 28 December 2026

Inherited 1a2accd2a219f5c24d87930e462466c108f5fce3 against 1cfd5d919ea266fb37a0f43d4b46a7d13522dafa. Reviewed eight commits since 0a8ad58. No newer lock, submitted reviews, unresolved threads or local recovery checkout. Runs 52362619855 and 52362619870 fail on the same public trigger in temporary-schema replay. Run 52362619929 passed signup and TVET on both layouts but stalled at Degree approval twice. Four other workflows passed. No acceptance credit transferred.

## Earlier records

# Agent 4 checkpoint · 2026-12-28

[Owner decisions D01–D15](OWNER_DECISIONS.md) approved 2026-12-28. Earlier pending labels are historical. Apply phased limits and verify institutional and release gates separately. No merge or deployment without explicit owner approval.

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

## TVET written work · 28 December 2026

Agent 4, integration/agent3-campus-245, draft #246. The preceding Grade School tree was verified as GitHub object d9d1124. TVET written work now uses existing training assessments, instructor access, started intake, section and active enrollment. Optional written assignments can be published after intake start. Earlier required competencies stay frozen. My Campus and instructor views separate immutable text revisions from graded attempts. Sponsor reports do not receive answers or instructions. The current feedback and reassessment path remains authoritative. Roll back the application while retaining the additive TVET columns and submission table.

Local TVET database tests passed 13/13, including concurrent answers, exact cutoff, sponsor and peer isolation, retakes, completion and certificates. Focused TVET and Grade School frontend tests passed 32/32. Lint passed with seven existing warnings. A combined real TVET browser journey remains open. Next add explicit Grade School progression records to the returning-registration transaction. Require a prior activated placement and a later destination, without automatic promotion or grading policy assumptions. Check the integration branch and CI after publication. No merge or deployment.

## Grade School progression · 28 December 2026

Agent 4 on integration/agent3-campus-245, draft #246. TVET candidate object f87c645 follows the school assignment milestone. The Grade School returning-registration path now links to the latest earlier activated placement for the same school and learner. The registrar records continuation, promotion to a different class, repeat of the same class or section transfer. No grades automatically decide placement. Capacity, electives, separate activation, idempotent registration and platform billing remain in the original transaction. The source link and decision are protected against mutation. Older rows remain unclassified. A different class is checked for promotion because the schema has no class rank. The registrar must check the intended destination. The new columns are nullable for rollback.

Local PostgreSQL Grade School tests passed 9/9 including role denial, invalid promotion, successful linked promotion, retry, immutability and preserved pre-registration. Grade School UI tests passed 17/17 and the build passed. Next verify the remote CI for the combined changes. Then add separate institutional invoices and receipts under existing Campus finance permissions. Do not infer financial access from a guardian or sponsor academic relationship.

## Agent 5 takeover · 2026-12-28

Sole owner Agent 5. Draft #246, integration/agent3-campus-245 at e01fb7cadc7606cb3bcfaf872555e057a847c367, main 1cfd5d919ea266fb37a0f43d4b46a7d13522dafa. GitHub reported mergeable, 56 commits, 133 files, seven commits since 939618d, no reviews or threads. #213 merged. All seven workflow runs succeeded on this inherited head (52318234547, 52318234558, 52318234641, 52318235036, 52318235589, 52318234994, 52318234675). No later revision inherits these results.

Local source archive checked against the recursive Git tree. No earlier local worktree, stashes or uncommitted work available. Publish via non-forced updates against the verified parent. Preserve all migrations through school progression and all previous branches. Original architecture DOCX unavailable here. Use the checked-in traceability and acceptance register for documented requirements and flag unresolved policy decisions. Next run focused regressions and implement separate institutional finance with explicit financial consent. Prior manual, hosted and recovery gaps remain open. No merge, deployment or live payments.

## Agent 5 · finance checkpoint and academic records · 28 December 2026

Draft #246 on integration/agent3-campus-245. Verified ownership checkpoint 6c67e39b139836652b25961259f04f8eee8755c9 passed seven workflows. Published finance at 93db48539890b88113df62312b4ce3f609fe5c8a. The combined Campus acceptance and staging package passed on that commit. Check remaining runs against their exact heads. No production access, live processing, deployment or merge.

Node 24.24.0, synthetic PostgreSQL 19.0, locked npm install. Baseline four database suites passed 44/44. During finance development, the full serial test/*.database.test.js run passed 102/102. Backend npm test without a database passed 515 with 55 conditional skips. Frontend npm test passed 529/529. Build passed, lint reported seven pre-existing warnings, both npm audits found zero known vulnerabilities. After MFA and per-engine coverage, node --test --test-concurrency=1 test/{tvet,campus-foundation,grade-school,billing}.database.test.js passed 45/45. Prisma validate, fresh migration deploy, replay and the seeded pre-20261227000700 upgrade passed. Preserve migration 20261228190000_institutional_finance and its append-only records on application rollback. Reconcile issued invoices, credits, payment references, reversals, consents and receipts after restore. Rehearse coordinated object recovery separately.

Use the Campus billing grant for institutional records. No platform ledger allocation. USD and LRD use integer hundredths. Schedules are immutable versions with academic labels and optional scoped program/class IDs. To correct an unpaid invoice, credit it or cancel and reissue. Reverse payments before cancellation. Sponsor reads require a confirmed Sponsor relationship and separate learner consent for the current campus, engine and relationship version. Recheck after read and before display. Visible sponsor statements poll every ten seconds. This does not guarantee instant revocation. No degree sponsor relationship exists. Verify institutional policies including minor consent, additional currencies, linked academic periods and exports before rollout.

Following finance, local desktop and mobile Chromium journeys passed with the real Campus API and isolated PostgreSQL. Finance staff issued a schedule, invoice and partial payment. Learner receipt and Grade School submission passed. The mobile result panel previously raced release. Both layouts now wait for Released before publication and confirm the term total. TVET learner submission, peer and sponsor denial, instructor retrieval, feedback, competency reassessment, completion and certificate access passed on both layouts. Staff actions in the TVET scenario use authenticated HTTP. Pending full verification of the new candidate. Keep official transcript issuance, policy-based GPA, graduation, assessment gates, family privacy UAT, hosted notifications and recovery open. Next review approved transcript policy and registrar authority, then close independently verifiable acceptance gaps.

## Progression, fee scope and consent · 28 December 2026

Agent 5 · draft #246 · integration/agent3-campus-245. Verified published parent f108ec7be1b0282dbd739dade7d38f75b6ff9095. All seven workflows passed there, including the expanded Campus archive comparisons. Main still 1cfd5d919ea266fb37a0f43d4b46a7d13522dafa. The older 93db485 management workflow was superseded and cancelled. Check the current head independently. The parent added private learner finance notices, published-result totals and TVET archive checks including submissions, results and certificates.

This candidate links fee schedules to institution-scoped school periods, degree terms and TVET intakes. New invoices require the matching registration or enrolment for linked periods. Existing manual year and term labels remain supported. Historical invoices retain their own line items and amounts. No new migration since finance. Records stay append-only. Keep the finance migration and backups when rolling the application back. Status history projects only the current institution's registrar decisions, including the prior status on new events. Archiving preserves the graduation decision and published results. No new GPA, class rank, certificate policy or automatic progression.

Local checks on the candidate changes with Node 24.24.0 and PostgreSQL 19.0:

- node --test --test-concurrency=1 test/{campus-foundation,grade-school,tvet,billing}.database.test.js passed 46/46 before adding further negative invoice assertions. The expanded Grade School finance case passed as part of the serial rerun. It rejects another tenant's period, a pre-registered period, an unrelated class and a repeated reference with a new key.
- npm test --workspace frontend -- degree-journeys institutional-finance passed 12/12 after correcting an inconsistent registrar test fixture. npm run build passed. npm run lint --workspace frontend had seven existing warnings and no errors.
- Local Playwright with Chromium and isolated database fixtures passed the four combined Campus scenarios, desktop and mobile. The expanded TVET journey passed separately on both layouts. It denies a sponsor before consent, uses learner consent, displays only the scoped balance and clears the open view after server-side revocation. The client refreshes after ten seconds and closes a stalled check after five additional seconds. This is bounded revalidation while the browser is active, not instant removal from a disconnected device.
- Opportunities and management Playwright fixtures passed 44/44 across desktop and mobile. The synthetic read-only smoke probe unit test passed. No hosted session or institution was used.

Awaiting full head verification. Classification NOT READY. Next verify the candidate's Actions and archive comparisons. Phase 2–3 supervised institutional evidence is missing. Use docs/virtual-campus-institution-acceptance.md for the approved read-only environment and UAT evidence. No BW_UAT settings are available here. Hold Phase 4 additions including transcript issuance until foundation acceptance. Verify approved policies for GPA, official exports, degree sponsor relationships, minor consent and institutional reconciliation. Keep hosted delivery/MFA, scanning, private object storage, coordinated restore, physical devices, screen readers, low bandwidth and UAT open. No merge, deployment or live payment activation.

## Agent 1 · round 2 takeover · 2026-12-28

Verified draft #246 at 7f99c6344ecef146e4696d331e79366ac7acc974 against main 1cfd5d919ea266fb37a0f43d4b46a7d13522dafa. All 139 patches accounted for (+9281/-137), 60 commits, seven successful workflows, no review threads or submitted reviews. 55 open PRs and 251 branch names returned. API-only workspace, no mounted repository, prior worktrees or stashes available. Preserve published ancestry. Next prepare supervised role cases and review outstanding acceptance dependencies.

### Round 2 privacy and recovery candidate

Parent ea15618757533d5103946ce4b6510ec785d0aafb. Sponsor views now clear on reported disconnect and personal track changes remount the statement. Added refresh and two regression cases. Combined journey checks idempotent reversal and balance before archive comparison. Candidate CI pending. Next verify logs and complete role package.

## Agent 1 · verification and acceptance package · 2026-12-28

30b3ce30e5caffdcc67b27d94681d3fd72513172 on Actions, Ubuntu, Node 22.23.3/24.22.1, PostgreSQL 16. npm ci, npm run test --workspace backend (515 pass, 55 DB skips), npm run test --workspace frontend (533 pass), npm run lint --workspace frontend (7 warnings, zero errors), npm run build, npm audit and npm audit --omit=dev (zero reported), npm run test:database --workspace backend -- --migrate (103 pass), Prisma replay green. Jobs 161849723458 and 161849724085. Campus 161849517765 passed 103 before and after restore and preserved populated upgrade. 161849518147 passed four live journeys and matched 115 checksums including the reversal and grant/withdrawal drill. 161849517466 passed 14 browser fixtures. Jobs 390/768/1280 green including five restored Challenge objects in job 161849702087. Private packaging passed. Earlier Agent 5 Node 24 log 161838186446 matched all 55 skipped names to PostgreSQL passes. No inference of hosted recovery or institutional approval.

New candidate adds stage bucket and credential separation checks, keyboard and network retry, all-table synthetic restore comparisons, pinned previous service probe and 19 pending case cards. Local Node 24.24.0 node --test scripts/campus-institution-smoke.test.mjs passed one synthetic test. Node syntax, shell syntax and YAML parsing checked. Next verify new Actions logs independently and record results in #246.

## Campus private object checkpoint · 2026-12-28

Parent 7b73d9e630d86080790314783fbecd9087e1a2b8 passed the four combined journeys including browser offline/keyboard retry, restored database and prior-service read probe in job 161853292095. Its classroom bytes remained in memory. The next candidate captures synthetic uploads independently, matches the restored inventory and tests service access against the clone. Also reserve the Campus bucket in both preflight checks and record D15. Recheck the exact candidate Actions evidence on draft #246 before relying on any counts. Prior 30b3ce3 management run was superseded and cancelled.

Next task after CI is the owner-authorized isolated Campus preview and witnessed role package, starting with U01, S01 and T01. Keep production-mode package closed. See PR body for final per-head results, failures and unresolved gates.

## Final MVP freeze · 28 December 2026

A01–05. Confirmed parent fa64112064043bbd70beaa5aaed4d5ad37048de6, draft #246. Compared git hash-object of both uploads with published blob IDs. Retrieved 32 master sections, 13 tables and 92 sprint bullets. New governance and root AGENTS.md supersede historical missing-source notes. Next complete traceability and check billing dispatch. Hosted resources and human acceptance remain open.

### S12.06 · automatic notice and recipient correction

Freeze d6474e8c64e513a2d7cd5b79a479ec8bbde2e73f verified both original Git blobs. Baseline audit of 102 control groups in docs/governance/MVP_REQUIREMENTS.md. billing.service.js now selects effective scoped grants and suppresses withdrawn legacy recipients. server.js runs hourly for the preview allowlist only. billing.database.test.js adds audience, isolation and destination checks. Node syntax checked. Run npm run test:database --workspace backend -- --migrate in isolated Actions and check results on #246. Next test Event registration, Ghana admissions and connected messaging across accounts.

## Global workflow candidate · 28 December 2026

Parent 57e11e07849843d1fb259231d19d07d60b68db99 added preview billing reminders. S05.04, S06.01–06, S07.04–06, S08.01–06, S12.04 and S14.03. Added global-journey.js from learning.database.test.js with five synthetic identities, Ghana program and admission, network, sharing, internal event review and post-block denial. Added transactional submission notifications in learning and opportunity services, kept Job receipts separate, corrected category colors in opportunities.css, challenge-sidebar-card.css and explore.css with stronger explore-layout.spec.mjs checks. Local Node 24 syntax checks passed. Next inspect PostgreSQL and full Chromium logs for this exact revision. No hosted claims.

### S04.04–05, S06–08 and S14.07 · integration corrections

57e11e07849843d1fb259231d19d07d60b68db99 passed both PostgreSQL runs (103 each, job 161870264040) including billing notice eligibility. 03de081ad8287bb99e6939c85b8df8519521691b failed two integration assertions in job 161872341049. The new scholarship receipt accompanied exactly four interview notices. The blocked conversation concealed existence with 404. Keep the four interview checks and require one additional receipt, and check the exact concealed response. The Ghana admission assertions succeeded before the later block assertion. Do not treat that revision as green.

Add staff profile view context through OrganizationStaff, PublicPersonPage, AppRoutes and notifications API/routes/service. Require verified active organization, current staff management and MFA, active target membership, block checks, private actor audit and one recipient notice per organization per UTC day. No organization-profile notification. Time ten synthetic reads after warm-up with acceptance-timing.js in global-journey and billing.database.test.js. Check the latest PR body for authoritative candidate results and timing. Next verify all workflows, remaining operational blockers and the 19 role cards.

## Owner ratification · 28 December 2026

A06 records all 15 decisions. Branch parent 32eb4fbc01e0694d2269634b8bb9f7349aae1442 failed PostgreSQL job 161874977155. Correct the required Organization.verifiedAt filter in notifications.service.js and enforce master §§2, 11 and 32 on new public comments in organization-posts.service.js. Exercise learning.database.test.js, manual-identity-review.database.test.js and organization-staff.database.test.js with npm run test:database in backend and both Node regressions. See draft #246 for candidate SHA, commands, evidence and remaining gates.

## S01.08 · S04.04 · S05.01 · S14.03 · 28 December 2026

276529292a005fbddf330036c45efab4eb641645 records D01–15 and fixes staff profile access and public comment eligibility. Extend backend/test/manual-identity-review.database.test.js from signup through identity review to publication with a synthetic inbox, photo processor, saved profile and credential fixtures. Keep the original missing-birth-date repair case. Database evidence only. Run npm run test:database from backend on an isolated migrated database and review the exact #246 workflow runs. Remaining tasks include a complete browser journey and D14 authorization tests. No hosted or institutional sign-off.

D14 · backend/test/campus-registrar-scope.test.js checks Degree permission resolution, active membership, disabled engines, scope separation and revocation under node --test. School and TVET registration route policy still needs review. This test confers no new rights.
