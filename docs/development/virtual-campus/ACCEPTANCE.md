Current regression includes the scope of organization profile views, connected-program sharing, Event and admissions notifications, and preview billing recipients. Check the latest #246 evidence before using the matrix. The global service journey uses synthetic accounts and PostgreSQL. It does not cover the complete user interface.

[Owner decisions D01–D15](OWNER_DECISIONS.md) approved 2026-12-28. Earlier pending labels are historical. Apply phased limits and verify institutional and release gates separately. No merge or deployment without explicit owner approval.

Global integration candidate pending exact-head verification. The scope index in [MVP requirements](../../governance/MVP_REQUIREMENTS.md) records baseline evidence. See PR #246 for the latest measured delta, including the synthetic Ghana journey, reminder grants and category identities.

# Final MVP acceptance

The original master and sprints are now [preserved](../../governance/MVP_SCOPE_FREEZE.md). Use [full platform matrix](../../governance/MVP_REQUIREMENTS.md) alongside the Campus evidence below. Historical missing-source statements no longer apply.

# Agent 1 · Round 2 · NOT READY

Use the historical A–H matrix below with [19 role cases](ROLE_CASES.md), [owner decisions](OWNER_DECISIONS.md) and [recovery procedure](RECOVERY.md). No original BrightWay_COMPLETE_MASTER_ARCHITECTURE.docx, separate approved Campus master or VR AI University blueprint located. Trace checked-in requirements only. Current test revision and job references are recorded in draft PR #246.

| Scope | Implementation and verification anchor | Remaining gate |
|---|---|---|
| Foundation A–C | Campus permission grants, eligibility, admissions, active placement and teaching assignment routes, independent workspace and My Campus. Campus database, fixture and combined tests. | U01–05, S01–04, T01–04, supervised placement, calendar and witness review |
| Learning and records | Degree attempts, result revisions, school attempts and TVET submissions, classroom interfaces and real API journeys | D02–06. Written scope only. No invented GPA, transcript, exam or degree award policy |
| Finance | InstitutionalEntry migration, institutional-finance.js, InstitutionalFinance.jsx. Append-only schedules and issue snapshots, per-schedule duplicate checks, one-invoice allocation, integer cents, campus-unique reference, corrections and separate billing. | F1–4, D09–10. Cross-version duplicate policy, scale and independent closing review open |
| Family | links, resolve, personalFinance and grant version checks. Account, track and withdrawal tests. | P1–3, D07–08. No instantaneous offline erasure. No higher education sponsor grants |
| Opportunities | Merged #213. Jobs browser workflow includes Scholarship and Challenge journeys. See [56 criteria](../../challenges-phase-2.md). | 49 hosted delivery and MFA return, 53 provider-backed coordinated restore |
| Shared platform | Node regression, management fixtures, Jobs and Campus journeys. Combined Campus mocks unrelated shell requests. | X1–3 real multi-account discovery, messaging, search, badge and session checks across products |
| Release | Private container package, staging preflights, PostgreSQL replay and restore, browser checks | Hosted delivery, alerts, scanning, coordinated restore, device and human accessibility, approvals |

# Engineering acceptance · Agent 5 · draft #246

Partial local evidence only. The [original register](../../virtual-campus-mvp-status.md) and [architecture traceability](../../virtual-campus-architecture-traceability.md) remain authoritative. See PROGRESS.md for revisions, environment and commands. No release decision.

| Requirement | Evidence exercised locally | Remaining acceptance |
|---|---|---|
| A · institutional and academic administration | Campus activation, configuration, engine grants, leadership entry and dashboard tests | Institution-specific configuration and physical-device UAT |
| B · admissions, enrollment, registrar | SQL placement, concurrent registration, approval, invitations and classroom denial before approval | Verify progression on real institutional data in approved staging and complete graduation journeys |
| C · teaching, calendars and timetables | Degree duties, registration conflicts, rescheduling, revocation and scoped rosters | Institutional access review and registrar exceptions |
| D–E · teaching and participation | Combined browser lesson, private resource download, announcement, discussion, attendance and progress | Hosted scanning, object restore, low bandwidth and actual devices |
| F · degree work | Text submissions, immutable attempts, concurrency and server cutoff exercised in campus-foundation.database.test.js | File submissions, configured limits, deadline accommodations and volume testing |
| G · exams and grading | Written tasks, instructor-only drafts, score bounds, release after deadline | Question banks, choice grading, keys, exam policy and authenticated proctor roles |
| H · official records | Frozen scale, released total, correction reason, personal record history and append-only database triggers | Semester totals, approved exports, graduation and independent policy sign-off |
| I · learner interface | Learning, My Campus, classroom, responsive browser runs and axe checks | Screen readers, sustained revocation, focus-related loss of unsaved answers and large histories |
| J · AI | No new entitlement or provider introduced | Keep disabled pending enrollment, minor privacy and provider review |
| Grade School | Registration, attendance, guardian gates, published text assignments, immutable answers, weighted results and feedback | File submissions and institutional acceptance of explicit progression |
| TVET | Intake, written submissions, instructor feedback, competency, retake and certificate tests | Real browser submission and complete practical journey |
| Finance | Existing billing regression covers platform fees | Separate institutional tuition, invoices, payments, balances, receipts and consent-scoped sponsor reports |
| Communications and audit | Existing generic Campus notifications and audit records reused. Scores and text omitted from messages | Hosted delivery, end-to-end notification destinations and audit exports |
| Family and sponsor access | Existing Grade School and TVET tests. No new access to degree grades | Consent and revocation UAT, financial permissions and minor protection |
| Platform integration | Existing personal accounts, organization workspaces, Learning and Campus exercised together. Backend and frontend suites cover Opportunities, networking, search and administration separately | Combined multi-account verification including cross-product discovery and unpublished-content privacy |
| Recovery and release | Clean migrations, populated upgrade, replay and local physical restore of 134 rows | Run archive restore on the candidate, compare records, rehearse coordinated object recovery and check remote CI before review |

## Data and permission boundaries

Instructor actions require the current assigned teacher and teaching permission. Learner actions derive identity from the session and active enrollment. The organization lock serializes competing writes. Composite keys tie task, classroom, institution and enrollment together. The existing preview gate, trusted origin, no-store response and MFA checks remain in force. Test database cleanup bypasses triggers only for synthetic rows inside the isolated test transaction.

Task publication is immediate. Only the latest attempt can be scored. A draft correction leaves the last release visible. Results use the sum of earned points over the sum of maxima, compare thresholds before rounding and require all current releases. Revisions retain scale and release identifiers. Confirm institutional policy before rollout. Generic notifications do not establish hosted delivery. No payment activation or production access.

## Agent 5 evidence · 28 December 2026

| ID | Status | Evidence and scope | Still required |
|---|---|---|---|
| Finance A–F | PARTIALLY VERIFIED | 93db485, institutional-finance.js, InstitutionalFinance.jsx, database suites for three engines and combined Campus browser journey | Large histories, reporting and institutional reconciliation UAT |
| Finance G–H | PARTIALLY VERIFIED | 93db485, grade-school.database.test.js, tvet.database.test.js and institutional-finance.test.jsx exercise consent, revocation, expiry, race, isolation, focus and late responses | Minor consent review, sustained revocation, degree sponsor policy, physical devices |
| H | PARTIALLY VERIFIED | f108ec7 degree-assessments.js and DegreePage.jsx show totals over latest published revisions. Database and browser assertions cover corrections and visibility | Independent institutional approval of GPA, export, official transcript and completion procedures |
| TVET | PARTIALLY VERIFIED | f108ec7 tests/campus/campus-live.mjs covers real submission to certificate on both Chromium layouts | Hosted, physical-device and instructor UI acceptance |
| Challenges 49, 53 | PARTIALLY VERIFIED | Existing Opportunities register and database tests cover reminder privacy, assignment checks and audit | Hosted MFA return, delivery, coordinated database and object restoration |
| Finance A–C · linked schedules | PARTIALLY VERIFIED | institutional-finance.js and InstitutionalFinance.jsx, linked period and program checks for three engines and real API school invoice journey | Institutional reconciliation, large histories and approval of financial policies |
| Finance G · live view | PARTIALLY VERIFIED | tests/campus/campus-live.mjs and institutional-finance.test.jsx, TVET sponsor denial, grant, withdrawal, recheck timeout, account switching | Browser polling delay, minor policy, physical device UAT |
| Progression B, H | PARTIALLY VERIFIED | degree.service.js, DegreePage.jsx, campus-foundation.database.test.js and grade-school.database.test.js, archive retention, registrar history and explicit repeat, transfer, continuation and promotion | Institutional placement and graduation review. No automatic ranking |
| Phase 2–3 operational acceptance | BLOCKED | docs/virtual-campus-institution-acceptance.md and scripts/campus-institution-smoke.test.mjs | Authorized hosted test sessions, institution witnesses and coordinated storage recovery |
