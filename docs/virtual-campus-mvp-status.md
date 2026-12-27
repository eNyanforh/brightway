# Virtual Campus MVP acceptance tracker

Developer B · 2026-12-27 · target 2027-01-31 · release blocked

## Phase 1 evidence and integration boundary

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

Local Node 24.24.0 preview policy tests passed (2). Router syntax checked. HTTP and database behavior remain unverified.
