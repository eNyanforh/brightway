# Virtual Campus MVP acceptance tracker

Developer B · 2026-12-27 · target 2027-01-31 · release blocked

## Acceptance update for 28 December 2026

The current review sequence is #240 → #241 → #242 → #243 → #244. Treat #240 as a consolidated candidate through #238. Keep production disabled. The table below supersedes the historical snapshots for these areas.

| Area | Evidence and remaining decision |
|---|---|
| Institutional navigation | [#241](https://github.com/eNyanforh/brightway/pull/241) verified scoped entry and revocation. [#242](https://github.com/eNyanforh/brightway/pull/242) verified expired duties, exam visibility across pages and in-app exam notices. |
| Learner discovery | [#243](https://github.com/eNyanforh/brightway/pull/243) separates staff from personal study links. Check its latest run and Developer 2 review before integrating. |
| Guardian and sponsor privacy | [#244](https://github.com/eNyanforh/brightway/pull/244) adds active-account checks for Grade School and TVET. Confirm local policies on minors and consent with participating institutions. |
| Cross-module compatibility | [#213](https://github.com/eNyanforh/brightway/pull/213) shares Account and end-of-schema insertion points. Preserve Challenge and Campus relations and migrations. The individual branch tests do not establish combined migration safety. |
| Phase 2 and 3 acceptance | Run the read-only institutional checks with consent and supervised staging journeys. Verify private object recovery and scanning, accessibility, low-bandwidth operation and classroom workflows with Developer 2. Track permitted media separately from storage capability. |
| Phase 4 | Exam timetables and frozen grading rules are preparatory. Hold degree assessment submissions, scores, publication, corrections and transcripts until foundation acceptance. Preserve existing Grade School and TVET records. |

## Historical release decision after #216

**Blocked for production.** Phase 2 and Phase 3 are under implementation. Phase 4 has not started for degrees. Keep production disabled. No PR was merged. The target remains January 31, 2027. This section records the earlier status.

Main was 89d6b58 at reconciliation. [Shared schema coordination on #213](https://github.com/eNyanforh/brightway/pull/213#issuecomment-8126147254) is pending Developer A's response. Do not treat the message as sign-off. No Opportunities implementation was changed. Review the following dependent PRs in order after #216. All 28 workflows triggered on the listed revisions passed. The first #217 run rejected an invalid ALTER TABLE statement before application. The corrected migration passed on a fresh isolated database.

| Change and revision | Scope | Status | Runs |
|---|---|---|---|
| [#217](https://github.com/eNyanforh/brightway/pull/217) · 3aa158f | Learning program mapping and inactive admission placement | Tested | [combined](https://github.com/eNyanforh/brightway/actions/runs/52145081686) · [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52145081749) · [browser](https://github.com/eNyanforh/brightway/actions/runs/52145081689) |
| [#218](https://github.com/eNyanforh/brightway/pull/218) · dc82a96 | Private replies, locking, reporting, pinning and editing | Tested | [combined](https://github.com/eNyanforh/brightway/actions/runs/52145107729) · [browser](https://github.com/eNyanforh/brightway/actions/runs/52145107751) · [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52145107721) |
| [#219](https://github.com/eNyanforh/brightway/pull/219) · b00597f | Prior credit, prerequisites, corequisites and course publication | Tested | [combined](https://github.com/eNyanforh/brightway/actions/runs/52145292684) · [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52145292641) · [browser](https://github.com/eNyanforh/brightway/actions/runs/52145292658) |
| [#220](https://github.com/eNyanforh/brightway/pull/220) · 1a5707f | Module release, sequencing and content editing | Tested | [combined](https://github.com/eNyanforh/brightway/actions/runs/52145464067) · [browser](https://github.com/eNyanforh/brightway/actions/runs/52145464018) · [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52145464106) |
| [#221](https://github.com/eNyanforh/brightway/pull/221) · f75d2b0 | Role-specific dashboard summaries | Tested | [combined](https://github.com/eNyanforh/brightway/actions/runs/52145613532) · [browser](https://github.com/eNyanforh/brightway/actions/runs/52145613585) · [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52145613519) |
| [#222](https://github.com/eNyanforh/brightway/pull/222) · c12e077 | Academic windows, closure and verified contact details | Tested | [combined](https://github.com/eNyanforh/brightway/actions/runs/52145800014) · [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52145800101) · [browser](https://github.com/eNyanforh/brightway/actions/runs/52145800070) |
| [#223](https://github.com/eNyanforh/brightway/pull/223) · 435e5fd | Scoped, version-bound leadership appointments | Tested | [combined](https://github.com/eNyanforh/brightway/actions/runs/52146018028) · [browser](https://github.com/eNyanforh/brightway/actions/runs/52146018009) · [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52146017967) |
| [#224](https://github.com/eNyanforh/brightway/pull/224) · f792400 | Transactional private classroom notifications | Tested | [combined](https://github.com/eNyanforh/brightway/actions/runs/52146168462) · [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52146168455) |
| [#225](https://github.com/eNyanforh/brightway/pull/225) · a44befd | Populated migration rehearsal | Tested | [combined](https://github.com/eNyanforh/brightway/actions/runs/52146337479) · [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52146337465) |
| [#226](https://github.com/eNyanforh/brightway/pull/226) · cb11d59 | Approved external readings and recorded video references | Tested | [combined](https://github.com/eNyanforh/brightway/actions/runs/52146523174) · [browser](https://github.com/eNyanforh/brightway/actions/runs/52146523227) · [PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52146523244) |

### Evidence on cb11d59

- Backend tests passed 482, failed 0 and skipped 55. PostgreSQL separately passed 97 tests before and 97 after restore with no skips. Migration replay, clean deployment and the populated upgrade from 97 to 104 migrations passed. The upgrade retained the synthetic student's number, program, level and role restrictions. The archive comparison includes records and resource metadata, not object storage bytes.
- Frontend passed 504 tests, build and 14 synthetic browser cases. Lint produced seven warnings and no errors. Five policy tests passed locally.
- Two combined browser runs passed using actual Campus services, Prisma and PostgreSQL, a stubbed account shell, synthetic users and memory file storage. The classroom axe scan covered the learner view. Dashboard through announcement observations were 860 and 844 ms. These are not production load tests. Some setup and teaching steps used HTTP or service calls outside the UI.
- Changes since #216 cover 29 files including seven new migration directories, Prisma relationships, Campus workflows, the degree service and validation modules, grade-school and TVET admission filters, DegreePage, database tests, policy tests, browser fixtures and technical documentation. See [architecture and API contracts](campus-higher-education.md).

### Remaining acceptance work

| Area | Status | Next acceptance check |
|---|---|---|
| Institution and people | Under implementation | Complete leadership/profile configuration, grading rules, returning student registration, semester changes, assistant and examination officer permission boundaries. Review guardian and minor protections with real institutional policies. |
| Courses and teaching | Under implementation | Finish catalog lifecycle and version history, richer lesson authoring, accessible pagination, bulk attendance and session changes, moderation escalation, student timetable exceptions and reminder delivery. Verify inactive, suspended and reassigned roles across every engine. |
| Files and live classes | Blocked | Validate a private storage deployment, recovery of objects, approved scanning and transcoding for Office, audio and video. Confirm provider meeting admission controls. Public reference links cannot replace protected recordings. Native conferencing remains outside the launch path. |
| Regression | Under implementation | Test the reviewed combined tree with Developer A's changes, complete signup-to-results journeys, manual accessibility, low-bandwidth, performance and privacy review. |
| Degree assessments and records | Not started | After the Phase 2 and 3 gates, implement assignments and immutable submission history, examinations, scoring, publication and transcripts. Do not infer grades from learner activity or prior-credit records. |

## Historical decision · 27 December 2026

**Blocked for production.** The following snapshot supersedes earlier scope and test summaries retained below. Latest main checked at 89d6b58. Integrated review candidates include #212 unchanged. Use the sequence in [the architecture decision](campus-higher-education.md). No merge, production database operation or live activation took place.

| Milestone | Classification | Evidence and boundary |
|---|---|---|
| #211 private resources and meetings at 5a74fce | Tested | [Database](https://github.com/eNyanforh/brightway/actions/runs/52142849761), [frontend](https://github.com/eNyanforh/brightway/actions/runs/52142849597), [combined](https://github.com/eNyanforh/brightway/actions/runs/52142849723). The synchronous rejection test was corrected. PostgreSQL ran 97 tests before and after restore. The browser transferred a normalized image with an in-memory object store. No live meeting provider was contacted. |
| [#214](https://github.com/eNyanforh/brightway/pull/214) registration at d6a4433 | Tested | [Combined](https://github.com/eNyanforh/brightway/actions/runs/52142881828) learner request → no room access → registrar approval → classroom. [Frontend](https://github.com/eNyanforh/brightway/actions/runs/52142881722). |
| [#215](https://github.com/eNyanforh/brightway/pull/215) attendance at debd3c1 | Verified for the limited journey | [Two browser runs and populated restore](https://github.com/eNyanforh/brightway/actions/runs/52143107524). Lecturer finalizes, student views attendance and completes lesson, checks classroom with axe, restores six tables and compares every row including audit records. |

All three workflows passed on each of these heads. [Registration PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52142881684) exercised 96 migrations. [Attendance PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52143107430) exercised 97 migrations and replay. Backend tests passed 480 with 55 skipped. The separate PostgreSQL suite passed 97 with zero skips before restore and 97 with zero skips afterward. [Attendance frontend](https://github.com/eNyanforh/brightway/actions/runs/52143107471) passed 504 tests, build and 14 synthetic browser cases. Lint reported zero errors and seven hook warnings across Grade School, TVET and Posts.

Browser testing used a seeded institution, synthetic accounts and cookies, a simulated account shell and actual Express, Prisma and PostgreSQL Campus requests. Staff setup and degree creation used a mix of service, HTTP and UI operations. Two observations from the student dashboard after navigation through seeing the announcement were 880 and 883 ms in the #215 workflow. They do not establish a latency target. Automated axe scope was the learner classroom only.

### Remaining launch gates

- Phase 2 under implementation. Complete profile configuration, admissions mapping, scoped department appointments, registrar delegation review, guardian safeguards, calendar exceptions, returning students, academic history and prerequisite rules. Restrict preview to verified eligible organizations.
- Phase 3 under implementation. Complete content scheduling and editing, recorded media and document scanning, replies and moderation, reminders and notifications, recurring schedule exceptions, accessible pagination, bulk attendance and full dashboard metrics.
- Phase 4 blocked by the acceptance gates above. Keep existing Grade School and TVET records intact. Degree assessment, grades and transcripts require separate verification.
- Before release run a populated pre-upgrade migration, live private storage and object recovery checks, multi-institution and minor privacy review, manual accessibility and load testing, complete platform regression and explicit production approval. Coordinate #190 and #213 shared Prisma changes with Developer A.

## Historical Phase 1 evidence and integration boundary

Main 6bde6f6 (#200). Merged #179 removed mounts, staff permissions and navigation while retaining Prisma data. See docs/virtual-campus-retirement.md for historical decisions. AppRoutes redirects legacy links to Organization. The Campus service rechecks session, account, approved organization and enabled membership. Eligibility requires verified Liberia operation and product availability. Verify university categories before widening eligibility.

Open #184–187 overlap. #187 at ff5cee1 contains cumulative workspace work including three migrations. Its enabledEngines backfill assumes the legacy engine. Reconcile migration order, permissions and route ownership before importing any of them. Do not merge duplicate mounts. Review #177 separately. Keep billing dormant.

Shared change proposed here only in backend/src/routes/index.js. Restore GET /organization-workspace/:organizationId/campus via the existing authenticated router in development/test only. Set VIRTUAL_CAMPUS_PREVIEW_ENABLED=true and VIRTUAL_CAMPUS_PREVIEW_ORGANIZATION_IDS to comma-separated UUIDs. Unset to roll back. No writes, schema, Opportunities, navigation or authentication changes. Coordinate with Developer A before integration.

## Acceptance matrix

Source evidence is provisional. Record commit and command for implemented code, result for tested code, journey evidence for verified behavior and recovery plus release approval for production readiness. No journey verified yet.

| Area | Evidence on main | Pending acceptance |
|---|---|---|
| A | Dormant setup, eligibility and audit service | Register and verify all institution types, configure admins, departments, programs, years and terms |
| B | GradeSchoolRegistration and TvetEnrolment | Invite, admit, enroll existing account, change status and verify learner profile and progress. Admission alone grants nothing |
| C | Teaching permission referenced but absent from active staff path | Invite lecturer, restrict roster and grading by assignment, revoke access |
| D | TVET modules and Learning service | Publish objectives, lessons, private documents and recordings. Confirm enrolled access, announcements and progress |
| E | Both engines retain schedules and attendance | Verify participation, discussions, resources and attendance edits. Native live video unverified and optional |
| F | Submission workflow unverified | Test deadline boundaries, late policy, text/file history, feedback and notification |
| G | Assessment and score models retained | Schedule quiz and exam, protect keys, enforce attempts, grade choice and written responses, publish |
| H | Scores and results retained | Check gradebook, semester totals, personal results and scoped exports |
| I | Campus entry retired | Verify dashboards, deadlines, errors, empty/loading states, keyboard and mobile navigation |
| J | Sprint 7 excludes admissions from AI entitlement | No Campus AI route enabled here. Locate provider and verify disabled flag, active enrollment, minor privacy, retention, token and spend limits before exposure |

## Release evidence required

1. Use two institutions and distinct admin, lecturer, learner and outsider sessions. Verify registration, setup, program creation, invitations and course enrollment.
2. Publish and access a lesson, assign work, submit, grade and receive feedback. Verify notifications and search never leak unpublished records.
3. Deny outsider, revoked staff and cross-institution reads, writes, files and exports. Verify audit records, origin checks, rate limits and private storage.
4. Run backend/frontend suites, PostgreSQL migration from populated and empty databases, backup restore and record comparisons, browser journeys, accessibility, mobile, load and Opportunities regressions. Capture CI links and failures.

Next gate is authenticated preview integration against PostgreSQL. No production verification or migration performed.


## Restoration decision log · 27 December 2026

This entry supersedes the read-only preview plan above. Under implementation, isolated development/test data only. No production activation. Base 6bde6f6. No review threads or conversation comments returned for the seven reviewed PRs.

| PR | Decision |
|---|---|
| #177 | Port serial registration reads to avoid concurrent queries on one transaction. Defer shared error middleware. |
| #179 | Retain data preservation, dormant worker and production closure. Replace retirement behavior only in preview. |
| #184 | Recover the dual-engine backfill through #187 once. Reject empty allowlist entries. |
| #185 | Use cumulative tenant constraints, scoped grants and engine configuration. Stop migration on inconsistent data. |
| #186 | Use cumulative versioned onboarding and resume flow. |
| #187 | Port selected snapshot ff5cee1, 12 commits behind main. Preserve Job relations and models at all three schema conflicts and current organization page changes. Do not merge earlier branches on top. |
| #201 | Superseded by this router. All four Actions succeeded on 13608c4. Do not mount both. |

### Phase 2 review boundaries

Coordinate schema, route registration, configuration, shared navigation and Organization workspace before merging. No changes to account authentication or Opportunities logic. Preview requires explicit NODE_ENV development or test, VIRTUAL_CAMPUS_PREVIEW_ENABLED=true and VIRTUAL_CAMPUS_PREVIEW_ORGANIZATION_IDS set to comma-separated organization UUIDs. Use disposable data only. Academic registrations may invoke existing internal billing logic. Never connect preview to production services.

Implemented for review under /organization-workspace/:organizationId/campus are onboarding, completion, setup, activate, pause, resume, settings, workspace sections, engines, configuration, membership grants, history, announcements and academic APIs. Learner access uses /my-campus. No claim of end-to-end verification. Reuse existing membership invitations. Verify suspension, replay and revocation before acceptance.

Grade School handles class/section/period schooling. TVET handles training programs and intakes. Neither establishes degree credits, faculties or university semester progression. Keep degree enrollment blocked pending a separate higher education model with institution-scoped departments, catalog, course offerings and credit records. Never map a university degree silently to training.

Migrations in order: enabled_engines, domain_foundation, onboarding. Before staging take a consistent pg_dump -Fc snapshot and restore with pg_restore --exit-on-error into a new isolated database. Compare campus IDs, enrollments, grades, grants and Opportunities counts before and after migrate deploy. Replay migrations and run isolation tests. On failure stop writes, preserve evidence, restore into a separate database and validate counts and relationships before any approved cutover. Do not reset or drop source records.

Remaining gates include all 20 journey checks, invitations and enrollment lifecycle, course-scoped lecturer access, student/guardian privacy, suspension, duplicates, browser/mobile accessibility, real backup recovery and regression evidence. No production sign-off.

### PR evidence

- #202 backend and shared permissions. First Actions run 52102808675 failed the disabled-path assertion on both Node versions. Keep the preview guard mounted even when disabled to return 404 before unrelated workspace authentication. Explicit raw NODE_ENV prevents the development default from enabling access. Rerun required.
- #203 frontend. Depends on #202 and shares the identical navigation module. Organization, Learning and authenticated routes expose preview entry only in non-production builds. Primary administrator pause and resume use the current version. Browser and accessibility evidence pending.

### Shared authorization review

The Organization staff response transaction reuses disabled membership IDs. On accepting a fresh invitation, revoke old enabled Campus grants for that membership and institution and log the count. New academic responsibilities require a separate grant. Temporary suspension still blocks access and intentional reactivation retains the assignment. Review with the Organization owner before merging. No invitation payload or Opportunities permission changes. PostgreSQL regression covers expiration, cancellation, wrong recipient, replay and stale access.

#203 proposes an isolated read-only Actions workflow for desktop, mobile and keyboard checks using synthetic responses. These checks do not establish API authorization.

#203 at f4fd7bf, Actions job 161108522632: 14 Playwright checks passed across desktop and mobile, including keyboard skip focus. Fixtures simulate API responses. This does not verify a live institution.

### Phase 2 test evidence and dependent drafts

Authoritative evidence for the branches listed below only. No merge or production approval.

| PR / revision | Test evidence | Limit |
|---|---|---|
| #202 067bb88 | BrightWay checks passed. Actions job 161109253514 reported 476 backend passes, 55 skips in the ordinary run, 95 isolated PostgreSQL passes without skips, 91 migrations and clean replay. The stale grant regression passed. | No frontend integration on this branch |
| #203 f4fd7bf | Job 161108631022 reported 495 frontend passes, including 8 activation and 4 management checks. Production build passed. Browser job 161108522632 passed 14 desktop/mobile fixtures. | Browser uses synthetic APIs |
| #204 4be4587 | Job 161110405255 passed 96 PostgreSQL tests without skips, 92 migrations and clean replay. Adds student invitation migration and scoped API. | Recovery job added separately. See campus-student-invitations.md |
| #205 166fe07 | Learning and enrollment controls depend on #203 and #204. | Verify in one combined build after branch reconciliation |

Journey ledger, numbered against the Phase 2 brief. Tested means individual automated checks, not production acceptance.

- 1–3 tested separately through HTTP onboarding, settings and Grade School calendar tests. Full institution registration through browser pending.
- 4 partial. TVET programs exist. Faculties, departments and degree programs need an approved model.
- 5 partial. Subject offerings and training modules have database tests. No university course catalog or credits.
- 6–8 partial. Staff invite acceptance, revoked or stale grants and assigned teaching have separate tests. Lecturer onboarding through the browser remains open.
- 9 tested at service/database level. Student invitation, decline/accept controls, cancellation and expiry are distinct from staff grants.
- 10–13 partial. Learner registration, eligibility, section capacity and roster checks exist. End-to-end course enrollment and student dashboard acceptance remain open.
- 14–19 tested in parts with assigned staff, cross-campus, guardian, duplicate, disabled membership and invitation scenarios. Require live browser proof for each role.
- 20 BrightWay regression and Jobs browser checks passed separately on #202 and #203. Check management and combined revision before release.

Next decision: preserve SCHOOL/NGO/COMPANY organization categories and add an institution-specific degree structure, or extend shared organization classification. Approval is needed before changing the shared taxonomy. Registrar-only access, student numbers, full academic history, degree progression, manual accessibility and live end-to-end acceptance remain outstanding.

Recovery run 52104048670 restored the archive, then failed a comparison of deparsed CHECK expressions (PostgreSQL rewrote parentheses and casts). Compare constraint identity, validation, relationships and non-CHECK definitions and rerun the PostgreSQL behavior suite on the restored copy. Do not claim recovery until that passes.

#205 initial job 161110974751 passed 3 invitation UI tests and 14 browser checks, lint (7 warnings, 0 errors) and build. A separate paired run tests the frontend with the #204 backend and seeded session cookies.

Job 161112619508 returned the same 465 changed lines on each side of the restore comparison, in different physical relation ID order. Compare by relation name instead. The combined job 161112081295 passed activation, invitation acceptance and denial of staff access on desktop and mobile with actual Express Campus routes and PostgreSQL. Session cookies were seeded and the unrelated application shell was stubbed. All #202 and #203 workflows passed. No main integration or deployment.

## Acceptance snapshot · 27 December 2026

Latest evidence supersedes earlier pending and failed run entries. All four implementation branches are drafts. Main remained 6bde6f6. Do not merge #201 separately. Review #204 against #202 and #205 against #203. Coordinate shared staff authorization, schema, navigation and CI before integration. Retire the branch-specific paired checks or move them to the final integrated revision. The two root PRs intentionally share the same campus-workspace module.

| Change | Status | Evidence |
|---|---|---|
| [#202](https://github.com/eNyanforh/brightway/pull/202) | Tested | All four workflows passed on 067bb88, including [regression](https://github.com/eNyanforh/brightway/actions/runs/52103331781) |
| [#203](https://github.com/eNyanforh/brightway/pull/203) | Tested | All five workflows passed on f4fd7bf. [14 synthetic browser checks](https://github.com/eNyanforh/brightway/actions/runs/52103133712) |
| [#204](https://github.com/eNyanforh/brightway/pull/204) | Verified in isolated PostgreSQL | [Recovery run](https://github.com/eNyanforh/brightway/actions/runs/52104711753) on 2be7740 passed 96 tests before and 96 after custom archive restore, no skips or failures. Clean migration replay, marker row, counts and constraint metadata matched. This is a synthetic database, not a production backup. |
| [#205](https://github.com/eNyanforh/brightway/pull/205) | Verified for the limited journeys below | [Paired test](https://github.com/eNyanforh/brightway/actions/runs/52104570939) on 534d3ea with #204 code e2bbe96 passed desktop and mobile. Only recovery workflow and documentation changed afterward on #204. [UI checks](https://github.com/eNyanforh/brightway/actions/runs/52104570967) passed. |

The paired check uses a seeded verified institution, synthetic users and authenticated session cookies. Browser steps activate the institution, send a student invitation, accept it in Learning and confirm no implicit enrollment or staff access. The existing organization service handles teacher invitation and acceptance. The HTTP portion grants scoped teaching, creates a year, semester, class, section, subject and offering, denies an unassigned teacher, assigns the teacher, checks duplicate registration and activates the learner. It verifies one roster entry and denial after suspension. The account shell is simulated. Registration and teacher assignment forms were not exercised end to end.

Release remains blocked. Still required are degree, department and credit modeling, registrar-specific access, institutional student numbers, end-to-end verification from institution registration to learner dashboard and results, manual accessibility and minor privacy review, performance measurements and a reviewed rollout. Do not treat internal billing side effects as approved for production. No deployment, live credentials or production migration.

## Integrated candidate

Main 6bde6f6 unchanged at reconciliation. No review threads, comments or reviews returned for #201–206. All available workflows passed on their current heads, #206 is documentation only. The approved Campus-local classification replaces the previous open taxonomy decision. See campus-higher-education.md. Combined regression pending. No production approval.

### December 27 candidate sequence

Review cumulatively in this order. No merge or production enablement authorized. The integrated tree supersedes the split PRs for validation. Preserve the originals for comparison. Reconcile shared Prisma and routing changes with #190 before integration. Run Campus CI from one checkout. On the materials branch expand the focused unit commands to both workspace suites.

| Candidate | Status | Evidence |
|---|---|---|
| [#207](https://github.com/eNyanforh/brightway/pull/207) | Tested | Seven successful workflows including [BrightWay checks](https://github.com/eNyanforh/brightway/actions/runs/52106190620), Jobs and Management. Combines #202, #204, #206 with #203 and #205. #201 is redundant. |
| [#208](https://github.com/eNyanforh/brightway/pull/208) | Tested | [Degree schema and engine](https://github.com/eNyanforh/brightway/actions/runs/52106421009). Enum migration precedes structure. |
| [#209](https://github.com/eNyanforh/brightway/pull/209) | Tested | [97 database tests before and after isolated restore](https://github.com/eNyanforh/brightway/actions/runs/52106869772). Scoped management, registration, teaching, roster, posts, attendance and completion. |
| [#210](https://github.com/eNyanforh/brightway/pull/210) | Tested | [Combined browser and API](https://github.com/eNyanforh/brightway/actions/runs/52107241684) and [synthetic browser](https://github.com/eNyanforh/brightway/actions/runs/52107241683). Auth shell stubbed. Real Campus API and PostgreSQL. Degree setup and teaching mix service, HTTP and browser steps. |

Private resources and scheduled external meetings under implementation. See campus-higher-education.md for constraints. Phase 2 and 3 remain under implementation. Outstanding items include delegated department roles, guardian review, complete profiles, admissions conversion, registration requests, prerequisites, calendar exceptions, full moderation, attendance corrections and finalization, notifications, broader media support and accessibility and performance validation. Phase 4 blocked on foundations. Release blocked on integrated regression, rollout review, privacy controls and live storage validation.

### Registration review and material checks

[#211](https://github.com/eNyanforh/brightway/pull/211) adds private file operations under degree/rooms/:section/lessons/:lesson/files and meeting scheduling. [Browser and API](https://github.com/eNyanforh/brightway/actions/runs/52107851699) and [frontend](https://github.com/eNyanforh/brightway/actions/runs/52107851745) passed on a57fe28 with memory storage. Initial PostgreSQL failure on invalid meeting input was a synchronous rejection assertion error. Corrected the test on e6b7769 and included main #212 unchanged.

Under implementation after #211, degree/request, degree/retract and degree/decide provide registrar review. Migration 000500 follows materials 000400 and adds a nullable request identifier. Pending applications grant no teaching or learning access. The browser suite exercises request and approval with real Campus endpoints, checks learner classroom accessibility and logs one elapsed time per viewport. This does not measure production capacity.

### Attendance review

[#214](https://github.com/eNyanforh/brightway/pull/214) follows #211. Attendance review follows registration. Migration 000600 adds revision and finalizedAt to existing marks. Under implementation, POST degree/finalize and degree/correct use the existing authenticated classroom and require an assigned instructor. Students see finalized marks only. Corrections after finalization require additional registrar authority. Export covers up to 500 marks, with no export when results are truncated. The combined test compares populated synthetic tables in a second PostgreSQL database. It does not back up R2 objects or prove restoration of production data. Session-level scheduling and bulk marking remain outstanding.

### Phase 2 placement

Under implementation on top of #216. Migration 000700 links published Learning programs and accepted applications to internal programs and students. POST degree/place accepts only admissionId and curriculumId. Registration remains inactive and consumes no seat. See architecture document for control boundaries. Campus Actions target main and task branches on one checkout. Developer A coordination posted on #213 before integration.

### Phase 3 classroom moderation

Under implementation. Migration 000800 introduces private one-level discussion replies, locking, categorized reports, instructor review and announcement revision and pinning. The room payload limits results to 50 topics, 20 replies per topic and 100 unreviewed reports. Notifications, escalation outside the classroom and complete revision history remain outstanding.

### Course controls

Under implementation after #218. Migration 000900 adds prior credit and course dependency records. Academic managers can publish draft courses, set prerequisite or corequisite rules before sections exist and record externally verified credit for another student. Requests, direct registration and approval revalidate eligibility. Prior credit is separate from grades. Automated recognition of completed internal courses depends on published results. Four local policy tests passed including cycle detection.

### Module availability

Under implementation after #219. Migration 001000 adds sequential, archived and releaseAt controls. Instructor forms use degree/editModule and degree/editLesson. Course content, completion and private material retrieval enforce module availability. Sequence edits require a free position. Earlier progress remains intact on edits. Rich text and complete version histories are outstanding.

### Role dashboard activity

Under implementation after #220. GET degree derives current academic period, pending course approvals and a manager-only event summary. Instructor totals include active enrollment across the visible timetable. Learners receive released lesson progress and finalized attendance. Announcements and upcoming external sessions are limited to enrolled or assigned sections without meeting URLs. Counts for timetable activity use the existing 200-section page. Full pagination, reminders and load profiling remain outstanding.

### Calendar and institutional details

Under implementation after #221. Migration 001100 adds calendar windows. POST degree/window, degree/cancelWindow and degree/closeTerm are manager-only. Add/drop extensions apply to course registration and withdrawal. Holidays block new scheduled external meetings and conflict with existing meetings. Contact and verified address fields use Organization. Weekly recurrence exceptions, cover art and notification delivery remain outstanding.

### Leadership scope

Under implementation after #222. Migration 001200 links a versioned organization membership to an institutional, faculty or department appointment. Only the primary administrator can appoint or revoke via degree/appoint and degree/revokeAppointment. Appointments confer no independent authority to read student files or modify teaching records. A membership version change requires reappointment. Examination officers and assistants remain unavailable until their specific duties have reviewed grants.

### Platform notifications

Under implementation after #223. Uses existing generic CAMPUS notifications for new announcements, replies, live meeting creation and cancellation, course decisions and attendance release or amendment. No shared schema or delivery service changes. No embedded class content or private destination. Scheduled reminder jobs and real device delivery are unverified.

### Populated migration acceptance

The PostgreSQL workflow now stages only migrations through 000600 from the current checkout in a disposable copy. It creates a verified synthetic organization, account, active campus, academic program, curriculum and enrolled student profile. It then applies the full migration tree and reads the same student through the scoped dashboard. No previous migrations are edited. Production backup verification remains separate.

### Approved external references

Under implementation after #225. Migration 001300 adds nullable lesson metadata. POST degree/reference requires assigned teaching authority and an approved provider path. No third-party embeds. Private Office, audio and video uploads remain blocked on provider validation, scanning, storage verification and privacy review. Five local policy tests passed.

### Period registration after #227

Under implementation. Migration 001400 adds term grading bands and DegreeRegistration with composite scoped foreign keys and one placement per student per term. Existing course enrollments supply backfill data. POST degree/grading and degree/registerTerm separate policy configuration from placement and course enrollment. Six local policy tests passed. Shared schema notice posted on #213. Do not enable production access.

### Bulk classroom attendance

POST degree/rollCall accepts one reviewed selection for every active enrollment on a class date, up to 500 learners. The assigned lecturer may save drafts or finalize and notify. Reject stale rosters and duplicate marks. No new migration. Under implementation with database and browser coverage.

### Delegated duties

Under implementation. Migration 001500 adds membership-bound section duties and examination sittings. Primary administrator manages duty and revokeDuty. propose is restricted to assistant drafts. sitting and cancelSitting require examination authority for that offering and use configured exam windows. Assessment authoring and marks are separate.

### Private media gate

CAMPUS_SCAN_ATTACHMENTS enables local ClamAV checks for documents and images. CAMPUS_PRIVATE_MEDIA additionally requires scanning and FFmpeg normalization of short MP3 and MP4 uploads. Both remain off by default. Local FFmpeg normalization and ffprobe inspection succeeded for a one-second blue video and silent audio. Three simulated scanner policy tests passed. ClamAV binaries, signature updates, isolated deployment and private R2 verification remain blocked here. No public bucket or third-party upload fallback.

### Course lifecycle and weekly scheduling

Migration 001600 adds draft snapshots and revision checks. POST degree/editCourse, duplicateCourse and reschedule are academic manager operations. Copies preserve course requirements without copying enrollment, private content or instructor assignments. Existing publication history remains intact. Changes to recurring schedules check teacher, room and student conflicts and notify active students. One-off exceptions and automated reminder delivery remain outstanding.

### Record navigation

GET degree accepts separate positive page numbers for faculty, department, program, curriculum, year, term, course, student, offerings, available, admission, requests and source. Pages contain up to 50 items with deterministic secondary sorting. Dashboard controls also update form selection lists. Search filters only the displayed page. Classroom replies, attendance exports and dashboard activity summaries retain independent limits.

### Separation of duties

Registrars who also study cannot create their own academic profiles, approve or decline their own requests, change their own status or bypass student selection. Section teachers and staff with assessment duties cannot be active or pending learners in the same section. Dual-role database tests exercise these restrictions. No schema changes.

### One-off class scheduling

Under implementation. Migration 001700 stores one override per local date and section. POST degree/moveClass and cancelClass check the manager grant, term, weekday and conflicts. Timetable changes are visible on the corresponding section and notify enrolled students. Seven local policy tests passed, including date rollover and seasonal time zone changes.

Both registration and approval recheck one-off moves against existing sections, including uncancelled exams and meetings. Local policy and media tests passed 11 of 11.

### Subsequent bookings

Under implementation. Recheck future moved sessions when adding or revising a weekly timetable, creating an examination sitting or scheduling a live meeting. Reject overlapping resources within the institution. Two PostgreSQL assertions cover a later offering and a later meeting. No migration or API change.

### Seven-day agenda

Under implementation. GET degree includes an agenda for assigned and enrolled sections on the current page, including local dates, rooms, moves and in-progress status at request time. A holiday cannot silently displace an existing moved session. The dashboard refreshes on request. Background reminder delivery and daylight-saving transition review remain open. Twelve local tests passed.
