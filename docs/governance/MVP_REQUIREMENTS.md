# MVP requirements and evidence ledger

**A08 amendment · 30 December 2026.** Prior verification markers describe the A07 baseline only. The contact extension requires its own evidence in PR #246 and owner walkthrough. No new verification credit or change to the 14 open gates. Tests cover contact consent, private drafts, legacy opt-in, cross-tenant denial, blocking, withdrawal, reviewer revocation, conversation links and replies in opportunities.database.test.js, job-cv-journey.js, messaging-flow.test.jsx and opportunities-flow.test.jsx.

**A07 amendment · 30 December 2026.** S06.01 and S06.03–06 cover the simplified Jobs flow below. Existing counts describe the last verified baseline. No additional acceptance credit. See [PR #246](https://github.com/eNyanforh/brightway/pull/246) for exact revision, CI and open gates. Test coverage includes job-intake.test.js, opportunities.database.test.js, job-cv-journey.js, opportunities-flow.test.jsx and opportunities.spec.mjs. Deferred recruitment regressions do not grant MVP verification.

[Owner decisions D01–D15](../development/virtual-campus/OWNER_DECISIONS.md) approved 28 December 2026. Approval changes policy status only. It earns no implementation or acceptance credit.

Baseline fa64112064043bbd70beaa5aaed4d5ad37048de6 with scoped deltas from 57e11e0 and 03de081, assessed 28 December 2026. See draft [PR #246](https://github.com/eNyanforh/brightway/pull/246) for exact latest candidate results. Do not carry a passing run to a later revision.

Count one item per bullet on sprint pages 3–6 plus ten grouped owner additions from final directive §§10–11. The 21 locked §32 checks are cross-references, not additional credit. A compound item requires all of its parts. This is coverage of this inventory, not a percentage of engineering effort.

V = VERIFIED for the named automated or static scope. I = IMPLEMENTED — VERIFICATION PENDING. P = PARTIALLY IMPLEMENTED. N = NOT IMPLEMENTED. B = BLOCKED. SUPERSEDED BY APPROVED DECISION and POST-MVP are outside the denominator. No partial credit.

Implementation 98/102 (96.1%). Verification 88/102 (86.3%). Human sign-off remains separate.

### Agent 5 · 28 December 2026

[Engineering, security, performance and role evidence](AGENT5_READINESS.md). 88 V, 10 I, 0 P, 0 N and 4 B. S14.07 earns scoped performance-test credit at 0d9de1afa4daef47cb6346c11cb7607f5bb39274. Three read targets missed at stress. This records execution of the required test, with no capacity or release approval. S13.06 and S14.01 scoped to master §23, server checks and the 19-role control mapping at 42bd04e3ccb6564e44f09deba7fb2db94bec9168. That revision failed a separate combined desktop journey. See the report for the required successor check. All remaining I and B rows retain their gates.

### Agent 4 · rollback compatibility · 28 December 2026

At 070d0dd61d12291346410323de56f7e49c983efa, [combined job](https://github.com/eNyanforh/brightway/actions/runs/52385262199/job/162035763327) passed six browser cases and the restored manifest comparisons, then failed schema equality at line 40. [SQL job](https://github.com/eNyanforh/brightway/actions/runs/52385262297/job/162035763975) passed 110/110 twice with zero skips. S14.03 retains scoped browser credit. No new row closed. Verify the successor and its rollback probe on draft #246.

### Agent 4 · 28 December 2026 · automated evidence

S14.03 has scoped combined evidence at 1790f41102539f14b913bf46a0d59877a8afbf4e. S01.06, S02.01, S02.06, S03.02, S05.05, S05.06, S06.01 and S06.04 use the automated cases in their rows. See [progress](../development/virtual-campus/PROGRESS.md) for local tests, exclusions and synthetic scope. No hosted acceptance or institutional credit. Earlier counts and open items below are historical.

### Agent 4 · scoped grants and application outcomes

S06.05 and S06.06 verified for automated scope at 4006cb43cb19cdb7192e27a804ca70176282334b. [Fresh and restored PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52381836949/job/162024092438) each passed 109 with zero skips, including learning.database.test.js and global-journey.js. The Event case covers both authorized and unauthorized reviewers, revocation, applicant status and notification isolation.

D14 / S14.01 / S14.03 follow-up adds separate engine registration grants and two browser application paths in tests/acceptance/organization-journey.mjs. See PROGRESS.md for local evidence. S14.03 subsequently passed its scoped combined journeys. S14.07 remains partial.

S01.08 / S14.03 · [Job 162015903610](https://github.com/eNyanforh/brightway/actions/runs/52379442407/job/162015903610) at 9edeaad4221f12520d6160588e5c19aecffe5abe passed five cases but mobile failed on a late route.fulfill after route.fetch. Only tests/acceptance/signup-publication.mjs and three documents changed since 504bb99. Use the existing Vite proxy for real routes and inspect browser responses. No new verification credit.

### Round 2 · additional scoped results at 504bb99f71b5925c0e811fc27eb95ed4f27ae2df

S02.02, S03.04, S07.02 and S14.05 join the source and implementation index below. [Both Node jobs](https://github.com/eNyanforh/brightway/actions/runs/52377779888) exercised organizations-flow.test.jsx, organizations.test.js and messaging.routes.test.js. [Fresh and restored SQL](https://github.com/eNyanforh/brightway/actions/runs/52377779875) each passed 109 tests including campus-foundation.database.test.js and learning.database.test.js with backend/test-support/discovery-stream.js. A real loopback HTTP client observed typing, cancellation, reconnection and withdrawal of the live stream after a block. No physical network or hosted credit. The same revision's [combined run](https://github.com/eNyanforh/brightway/actions/runs/52377779850) matched 118 migrations and 203 tables, verified read-only previous service behavior and recovered two private classroom files. Earlier limitations remain where not explicitly addressed.

### Additional regression evidence

S02.04, S05.01, S05.02, S05.03, S05.04, S08.06, S09.04, S10.01, S11.01 use the tests named in their rows. PostgreSQL evidence at 6e734b87ab8d121b33ef8ed2433fc0b7fc097e5f is [109 fresh and 109 restored passes](https://github.com/eNyanforh/brightway/actions/runs/52377026243). S08.06 also uses [desktop and mobile browser checks](https://github.com/eNyanforh/brightway/actions/runs/52375579747) at aa47a7b3c86d5e5ec6cf65257ac583687a7597c9. These are scoped results. Frontend lint failed on the later revision. Do not infer overall readiness.

S14.07 now includes mixed Degree dashboards with four synthetic readers and per-role visibility assertions, p95 61.99 ms fresh and 67.44 ms restored at concurrency four, 40 observations per run. No representative data volume, device, network or approved target. S14.06 additionally proves preservation of a staff role and rejection of an audit rewrite during the populated upgrade. Hosted coordinated recovery remains open.

### Round 2 evidence · aa47a7b3c86d5e5ec6cf65257ac583687a7597c9

New automated V rows S01.08, S04.03, S04.04, S04.05, S06.02, S06.03, S10.02, S10.04, S10.05, S10.06, S11.04, S13.02, S13.03 join the index below. Database rows refer to [fresh and restored PostgreSQL](https://github.com/eNyanforh/brightway/actions/runs/52375579614) with 108 passing on each, including historical replay. S01.08 uses [combined acceptance](https://github.com/eNyanforh/brightway/actions/runs/52375579752), six passing across both layouts. File stems ending in .database resolve to backend/test/*.database.test.js. Shared journeys are in backend/test-support and tests/acceptance. S06.02 uses frontend/e2e/explore-layout.spec.mjs and opportunities.spec.mjs in [management browser](https://github.com/eNyanforh/brightway/actions/runs/52375579747). Other V entries retain their earlier evidence scope. No hosted, physical or institutional sign-off implied.

| Scope | Total | V | I | P | N | B |
|---|---:|---:|---:|---:|---:|---:|
| S01 | 8 | 5 | 3 | 0 | 0 | 0 |
| S02 | 6 | 6 | 0 | 0 | 0 | 0 |
| S03 | 5 | 5 | 0 | 0 | 0 | 0 |
| S04 | 5 | 5 | 0 | 0 | 0 | 0 |
| S05 | 6 | 6 | 0 | 0 | 0 | 0 |
| S06 | 6 | 6 | 0 | 0 | 0 | 0 |
| S07 | 6 | 6 | 0 | 0 | 0 | 0 |
| S08 | 6 | 6 | 0 | 0 | 0 | 0 |
| S09 | 6 | 6 | 0 | 0 | 0 | 0 |
| S10 | 8 | 8 | 0 | 0 | 0 | 0 |
| S11 | 8 | 8 | 0 | 0 | 0 | 0 |
| S12 | 8 | 8 | 0 | 0 | 0 | 0 |
| S13 | 6 | 4 | 2 | 0 | 0 | 0 |
| S14 | 8 | 5 | 1 | 0 | 0 | 2 |
| DG | 5 | 2 | 2 | 0 | 0 | 1 |
| IF | 5 | 2 | 2 | 0 | 0 | 1 |

## Evidence index

Join each row by scope. Snn.mm means sprint nn, bullet mm. DG and IF reference decisions A02 and A03. Modules are relative to backend/src/modules, routes are representative under /api/v1 and C denotes /organization-workspace/:organizationId/campus. UI names refer to frontend/src pages or components. Models are in backend/prisma/schema.prisma. Tests identify suites, not blanket proof. Additional Campus journeys run from tests/campus/campus-live.mjs. S14 uses all domain checks plus .github/workflows and the recovery scripts.

| Scope | Master sections or exception | Source | Models | Route anchors | UI | Test anchors |
|---|---|---|---|---|---|---|
| S01 | 1–7,23 | auth/registration.service.js, profile/profile.service.js, credentials/credential.service.js, photos/profile-photo-review.service.js | Person Account PhotoAsset Profile EducationRecord ExperienceRecord CredentialReview MfaFactor | /auth/register /auth/mfa /profile/me /admin/profile-photos | RegisterPage ProfilePage CredentialReviewsPage | backend/test/registration.database.test.js, backend/test/manual-identity-review.database.test.js, backend/test/profile.database.test.js, backend/test/credentials.database.test.js, backend/test/mfa.database.test.js, backend/test/profile-photo-review.database.test.js |
| S02 | 4,8,22 | organizations/organization.service.js, organizations/organization-profile.service.js | OrganizationRequest OrganizationOperatingLocation OrganizationRequestAudit Organization | /organization-requests /organizations/:id | OrganizationRequestsPage OrganizationReviewPage | backend/test/organizations.database.test.js |
| S03 | 3,9,26 | organizations/organization-staff.service.js, campus/campus-permissions.js | OrganizationMembership OrganizationInvitation OrganizationStaffAudit CampusPermissionGrant | /my-workspace /organization-workspace/:orgId | OrganizationWorkspacePage WorkPage | backend/test/organization-staff.database.test.js, backend/test/campus-foundation.database.test.js |
| S04 | 10,16 | network/network.service.js, network/network-follow.service.js, notifications/notifications.service.js | NetworkPair NetworkFollow ProfileVisit ProfileViewNotification | /network /network/follows/:kind/:username /profiles/:username/view | NetworkPage PublicPersonPage NotificationsPage | backend/test-support/global-journey.js, backend/test/network.database.test.js, backend/test/network-follow.database.test.js, backend/test/notifications.database.test.js |
| S05 | 11–12,26 | posts/organization-posts.service.js, search/content-search.service.js, search/directory-search.service.js, recommendations/people-suggestions.service.js | MemberPost OrganizationPost PostComment PostLike PostRepost PostReport | /explore/posts /search /search/content /explore/suggestions/people | ExplorePage DirectorySearchPage | backend/test/manual-identity-review.database.test.js, backend/test/organization-staff.database.test.js, frontend/e2e/explore-layout.spec.mjs, frontend/e2e/content-search.spec.mjs, frontend/e2e/people-suggestions.spec.mjs |
| S06 | 13,16,28.2 | opportunities/opportunity.service.js | Opportunity OpportunityApplication OpportunityApplicationEvent OpportunityApplicationFile ChallengeEntry | /opportunities /organization-workspace/:organizationId/applications | OpportunitiesPage OpportunityDetailPage OrganizationApplications | backend/test/opportunities.database.test.js, frontend/e2e/opportunities.spec.mjs |
| S07 | 14,28.3 | learning/learning.service.js | Program AdmissionCycle AdmissionApplication AdmissionApplicationEvent | /learning/discover /learning/programs/:id /admission-cycles | LearningPage AdmissionDetailPage ProgramDetailPage | backend/test/learning.database.test.js, frontend/e2e/learning.spec.mjs |
| S08 | 15–16,27 | messaging/messaging.service.js, notifications/notifications.service.js | MessagingConversation DirectMessage MessageAttachment MessagingPresence MessagingTyping PlatformNotification | /messaging/conversations /messaging/shared-content /notifications | MessagesPage NotificationsPage | backend/test/messaging.database.test.js, backend/test/notifications.database.test.js, frontend/e2e/messaging.spec.mjs, frontend/e2e/notifications.spec.mjs |
| S09 | 4,17,20 | campus/campus.service.js, campus/campus-rollout.js | ProductAvailability VirtualCampus CampusPermissionGrant CampusAnnouncement | C C/workspace/:section | CampusActivationPage CampusManagementPage | backend/test/campus.database.test.js, backend/test/campus-foundation.database.test.js, frontend/e2e/campus-activation.spec.mjs, frontend/e2e/campus-workspace.spec.mjs |
| S10 | 18,20,28.4–5 | grade-school/grade-school.service.js | GradeSchoolYear GradeSchoolPeriod GradeSchoolOffering GradeSchoolRegistration GradeSchoolAttendance GradeSchoolAssessment GradeSchoolGuardian | C/grade-school /my-campus/registrations/:id | SchoolStudents SchoolTeaching MyCampus AcademicReport | backend/test/grade-school.database.test.js |
| S11 | 19–20,28.6 | tvet/tvet.service.js | TvetProgram TvetIntake TvetModule TvetAssignment TvetEnrolment TvetAssessment TvetResult TvetCertificate | C/tvet /my-campus/tvet/enrolments/:id | TvetLearners TvetTraining TvetReport | backend/test/tvet.database.test.js |
| S12 | 21,23 | billing/billing.service.js, billing/billing-core.js | BillingAccount BillingCharge BillingSemester BillingLedgerEntry CampusPayment CampusPaymentAllocation BillingAdjustment BillingAudit | C/billing /management/billing | CampusManagementPage ManagementPage | backend/test/billing.database.test.js |
| S13 | 22–23 | management/management-access.service.js, management/management-operations.service.js, management/management-authority.js | ManagementStaff ManagementAction ManagementCase ManagementStaffAudit | /management/access /management/statistics /management/tools/:kind | ManagementPage ManagementOperationsPage ManagementCasesPage | backend/test/management.database.test.js, backend/test/management-operations.database.test.js, frontend/e2e/management-operations.spec.mjs |
| S14 | 23–30,32 | auth/mfa.service.js, campus/campus.service.js, billing/billing.service.js, messaging/messaging.service.js | Session MfaFactor VirtualCampusAudit BillingAudit DirectMessage | /auth/mfa /health /health/database C | AccountSecurityPage CampusManagementPage MessagesPage | backend/test/mfa.database.test.js, backend/test/campus-foundation.database.test.js, backend/test/billing.database.test.js, backend/test/messaging.database.test.js |
| DG | A02 §10 | campus/degree.service.js, campus/degree-assessments.js, campus/degree-materials.js | DegreeStudent DegreeRegistration DegreeOffering DegreeAttempt DegreeResult DegreeResource | C/degree /my-campus/degrees | DegreePage DegreeAssessments | backend/test/campus-foundation.database.test.js, backend/test/campus-registrar-scope.test.js |
| IF | A03 §§10–11 | campus/institutional-finance.js | InstitutionalEntry VirtualCampusAudit | C/institutional-finance C/institutional-finance/statement C/institutional-finance/consent | InstitutionalFinance MyCampus | backend/test/grade-school.database.test.js, backend/test/tvet.database.test.js, backend/test/campus-foundation.database.test.js |

## Original and approved additional requirements

| ID | Scope | Required behavior | State | Evidence or remaining action |
|---|---|---|---|---|
| S01.01 | S01 | Initialize the brand-new BrightWay frontend and backend codebases; configure React/Vite, Express, Prisma and PostgreSQL. | V | Locked install, Prisma generation and build |
| S01.02 | S01 | Build Person, Account, Profile, Demography, mandatory professional Profile Photo, Education, Experience, Skills and Interests. | I | Confirm the professional-photo standard with reviewers |
| S01.03 | S01 | Implement authentication, password reset and 2FA. | V | Session, reset and MFA regression |
| S01.04 | S01 | Implement backend-calculated profile completion. | V | Completion fixture checks applicable fields and verified email |
| S01.05 | S01 | Build manual individual, education, experience and profile-photo verification workflows. | I | Witness complete manual review across identity and credential queues |
| S01.06 | S01 | Enforce locked verification rules: verified name protection, photo review after verification, 7-day verification target and 14-day public-removal rule for unresolved credentials. | V | profile-journey.js checks actual education and experience rows at day 7 and 14 and a false-status projection. signup-publication.mjs rejects a name patch and keeps the prior portrait public pending review. profile-photo-review.database verifies decisions. |
| S01.07 | S01 | Create the first BrightWay Admin verification workspace. | I | Validate queue ownership with independent staff |
| S01.08 | S01 | Acceptance: a user can register, complete the applicable profile, undergo verification, become Verified and unlock verified-only public publishing. | V | Combined desktop and mobile signup-publication.mjs with profile-journey.js. One account, credential and identity review services, 403 before approval, one verified published post after reload. Synthetic mail, media and session, browser routes intercepted |
| S02.01 | S02 | Build OrganizationRequest, Organization, global operating locations and organization types. | V | organization-request-changes.database verifies an edited GH to LR location and approval. organizations.database and organization-journey.mjs cover NGO and company requests. |
| S02.02 | S02 | Ask only for the representative role during organization request, plus the locked non-school question: 'Can this organization offer training/education also?' | V | OrganizationRequestsPage.jsx and organizations-flow.test.jsx match the exact training question and omit it for schools. Backend strict fields and both NGO answers are exercised in organizations.test.js. |
| S02.03 | S02 | Implement the 72-hour organization verification target. | V | Service computes 72 hours from request creation |
| S02.04 | S02 | Build BrightWay Agent assignment, checklist, notes, recommendation and organization setup assistance. | V | organizations.database. Concurrent assignment and recommendation, checklist and notes, private setup assistance, final handoff |
| S02.05 | S02 | Do not require organization evidence-document uploads in the MVP. | V | Request fixture creates without evidence upload |
| S02.06 | S02 | Ensure no organization becomes public or operational before BrightWay verification. | V | Pending and recommended requests have no organization. organization-request-changes.database, organization-staff.database and global-journey.js deny public, workspace, feed, directory, program and Event access on suspension. |
| S03.01 | S03 | Build OrganizationMembership, roles and granular permissions. | V | SQL invitation, acceptance and scoped grants |
| S03.02 | S03 | Implement Personal/Organization context switching without creating duplicate accounts. | V | organization-staff.database rechecks account and session IDs and population during switching. account-context-switcher, organization-staff-flow and campus-staff-entry cover header, drafts and stale access. |
| S03.03 | S03 | Use the same core staffing architecture for schools and non-school organizations. | V | OrganizationMembership reused by both staffing paths |
| S03.04 | S03 | Prepare permission extensions for Virtual Campus, but do not grant Campus permissions unless Virtual Campus is active. | V | Campus requires active eligibility before a grant. campus-foundation.database verifies pause, resume, disabled-product denial and revocation, including separate Degree rights. |
| S03.05 | S03 | Audit sensitive membership and permission changes. | V | Staff consent and revocation audit regression |
| S04.01 | S04 | Build Follow for individuals and organizations. | V | Follow event and idempotency checks |
| S04.02 | S04 | Build person-to-person Connection Requests, Received/Sent request views, acceptance and My Connections. | V | SQL consent, replay and relationship transitions plus network fixtures |
| S04.03 | S04 | Build blocking and enforce it across network, messaging and recommendations. | V | network.database and global-journey.js. Concurrent suggestion refresh excludes both parties, both message reads and retry denied after blocking. Transport reconnect remains S14.05 |
| S04.04 | S04 | Build Profile Views with locked notification behavior: Person -> Person can notify; Organization -> Person notifies; organization profile views do not notify the organization. | V | notifications.database and organizations.database HTTP visits plus global-journey.js scoped organization visits. Silent organization page, no personal viewer leak, blocked and unauthorized requests denied |
| S04.05 | S04 | Deduplicate repeated profile-view notifications. | V | notifications.database and global-journey.js. Competing visits produce one inbox notice in each tested context |
| S05.01 | S05 | Build verified-only public posting, commenting and reposting; verified organizations publish through authorized staff. | V | manual-identity-review and organization-staff database tests. Unverified publication, comment, answer reply and repost denied. Staff publish requires current grant and matching session |
| S05.02 | S05 | Build appreciation and content interaction records. | V | organization-staff.database. Concurrent likes, repeated removal and per-reader saved state. manual-identity-review.database covers repost and comment replay |
| S05.03 | S05 | Build Explore with For You and Following feeds. | V | Both post suites compare For You against Following before and after follow and visibility changes for people and organizations |
| S05.04 | S05 | Build People, Organization, Opportunity and Program discovery/search foundations. | V | global-journey.js. One applicant finds the person, organization, published Event and program. Suspension removes public listings and blocking removes the person |
| S05.05 | S05 | Use deterministic weighted recommendations first; machine learning is not required for MVP. | V | network.database verifies combined score, career, skills, interests, tie order, blocks and durable one-way dismissal. network.http and people-suggestions.spec.mjs cover identity, origin and both layouts. |
| S05.06 | S05 | Enforce all visibility, block and verification rules in backend queries. | V | organization-staff.database and manual-identity-review.database check blocked reads, saved posts, withdrawn content, photo access and copied management actions after membership revocation. |
| S06.01 | S06 | Publish and close Job vacancies under A07. Retain Scholarships, Challenges and Events. | V | opportunities.spec.mjs exercises four editors. opportunities.database checks persisted listings and applications. organization-journey.mjs links Event publication to review and selection. |
| S06.02 | S06 | Give every Opportunity type its locked unique gradient card identity. | V | Computed gradients for all four types on Explore and directory, mocked desktop and mobile listings |
| S06.03 | S06 | Build organization-defined questions and the internal Apply/Participate/Register flows. Jobs collect a name, email, optional phone and contact preference with explicit sharing consent (A08). | V | opportunities.database and global-journey.js. Internal submissions, missing required answer rejection, private Event answer review, Challenge opt-in and upload checks |
| S06.04 | S06 | Do not implement external application URLs or redirects. | V | opportunities.spec.mjs checks outbound drafts from all four editors. opportunities.database rejects external application and redirect fields on every type without persistence. |
| S06.05 | S06 | Track Jobs as Submitted, Withdrawn or Closed after submission. Keep employer review read-only with verified credential snapshots. Retain other categories’ decisions. Allow vacancy-specific messages and replies while keeping decisions outside BrightWay. | V | global-journey.js verifies Event selection, notification target and reviewer revocation |
| S06.06 | S06 | Keep applications private to the applicant and authorized organization staff. Deny Job recruitment routes and exclude private verification evidence. Protect account contacts, drafts and legacy submissions. Enforce withdrawal, blocking and Stop contact. | V | global-journey.js verifies Event draft privacy, unrelated reviewer and foreign organization denial |
| S07.01 | S07 | Build global education/training Programs and Admission Cycles. | V | SQL program lifecycle and admission windows |
| S07.02 | S07 | Build Learning > Discover for institutions, programs and open admissions. | V | discovery-stream.js checks institution, program and open cycle IDs through the three authenticated Discover queries, alongside directory and Event discovery. |
| S07.03 | S07 | Support global country/location filtering. | V | Ghana and Liberia filter fixtures |
| S07.04 | S07 | Build on-BrightWay admission applications and organization review. | V | SQL competing decisions and file isolation |
| S07.05 | S07 | Keep Admission separate from official Virtual Campus registration/enrolment. | V | Ghana acceptance SQL checks no registration, enrolment, or billing row |
| S07.06 | S07 | Organizations outside Liberia may use Discover/Programs/Admissions even though Virtual Campus is unavailable to them. | V | Ghana program and approved internal application with no Campus |
| S08.01 | S08 | Build direct messaging for connected individuals. Application threads use separate A08 authorization and grant no personal messaging access. | V | Connected-only SQL thread creation |
| S08.02 | S08 | Support text, images, documents and shared BrightWay content. | V | Text, attachment ownership and scoped sharing |
| S08.03 | S08 | Implement sent, delivered and read states. | V | Monotonic delivery and read state tests |
| S08.04 | S08 | Add Active Now, Last Active and typing indicators, subject to privacy. | V | Typing expiry and opt-out SQL checks |
| S08.05 | S08 | Build official BrightWay-to-user/organization messaging with the actual Admin actor retained in audit. | V | Management actor and public sender checks |
| S08.06 | S08 | Build the global Notification service with only All and Unread tabs in the primary UI. | V | notifications.spec.mjs checks exact All and Unread tabs on both layouts and clears rows on denial. notifications.database tests HTTP ownership, read and dismissal. Provider delivery separate |
| S09.01 | S09 | Build ProductAvailability and VirtualCampus eligibility services. | V | Availability and eligibility service tests |
| S09.02 | S09 | Virtual Campus is available only to eligible organizations operating in Liberia at MVP. | V | Denied unsupported operation and preview closure |
| S09.03 | S09 | Use verified operating location, not merely headquarters country, for eligibility. | V | Operating-location tests independent of headquarters |
| S09.04 | S09 | Build Virtual Campus activation, status, shared Campus permissions, announcements and settings. | V | campus-foundation.database. Setup and activation race, scoped grants, stale settings, announcement visibility on pause and resume |
| S09.05 | S09 | Organizations that do not activate Virtual Campus receive no Campus academic or billing permissions. | V | Inactive access and workspace denial |
| S09.06 | S09 | Support the two Campus engines: Grade School and TVET. | V | Separate school and training database journeys |
| S10.01 | S10 | Build Subjects/Courses, Classes and Sections, Academic Years and Terms/Semesters. | V | grade-school.database. Classes, sections, subjects, concurrent year creation, overlapping term rejection and capacity limit |
| S10.02 | S10 | Build period-aware subject offerings and compulsory/elective status. | V | grade-school.database. Compulsory and elective offerings, stale elective rejected and later selection persisted |
| S10.03 | S10 | Build teacher assignment with uniqueness for Academic Period + Class/Section + Subject. | V | Assignment conflict and scope constraints |
| S10.04 | S10 | Build admissions-to-registration and returning-student registration workflows. | V | grade-school.database. Accepted admission, returning registration, transfer and repeat fixtures. Witness reconciliation remains separate |
| S10.05 | S10 | Implement PRE_REGISTERED, ACTIVE, SUSPENDED and FORMER student states as applicable. | V | grade-school.database. Exact waiting text, pre-activation denial, suspension, former state and authorized restoration |
| S10.06 | S10 | Build schedules, subject-based attendance, draft/final attendance, assessments and grades. | V | grade-school.database. Timetable conflict, final attendance, score scope, weighted history and private drafts. Institution grading approval still required |
| S10.07 | S10 | Send parent/guardian absence alerts only after final attendance submission. | V | SQL draft privacy and finalized alerts |
| S10.08 | S10 | Keep Learning > My Campus restricted to students/learners; teachers use organization context. | V | Staff and learner navigation plus direct access tests |
| S11.01 | S11 | Build TVET Programs/Trades, Intakes/Cohorts, Sections, optional Modules and schedules. | V | tvet.database. Intake, program, section, module and module-free fixtures, conflicting schedule denial |
| S11.02 | S11 | Build instructor assignments scoped to Program/Intake/Section/Module as applicable. | V | SQL instructor scope and denial |
| S11.03 | S11 | Build learner enrolment and learner records. | V | Training-specific enrolment and roster |
| S11.04 | S11 | Build TVET attendance and applicable Parent/Guardian/Sponsor notifications. | V | tvet.database. Final attendance concurrency, rollback, confirmed parent, guardian and sponsor versus pending notice recipients. D08 financial consent independent |
| S11.05 | S11 | Support both score-based and competency-based/practical assessments. | V | SQL scoring and competency tests |
| S11.06 | S11 | Support Competent and Not Yet Competent outcomes. | V | Competency outcomes and reassessment history |
| S11.07 | S11 | Build completion and Certificate/Achievement records. | V | Certificate lifecycle and combined journey |
| S11.08 | S11 | Do not add online course delivery; Online Learning remains Post-MVP. | V | Separate in-person engine scope preserved |
| S12.01 | S12 | Build BillingAccount, ledger, charges, payments, payment allocation and adjustments. | V | Ledger, allocation and adjustment regression |
| S12.02 | S12 | Grade School rule: US$1 per officially registered student per semester. | V | Semester charge and uniqueness fixtures |
| S12.03 | S12 | TVET rule: US$1 per unique learner per Program/Intake duration; modules never create extra platform charges. | V | Intake uniqueness across modules |
| S12.04 | S12 | Admission acceptance alone must not create a BrightWay Campus charge. | V | Direct zero-row checks on Ghana acceptance |
| S12.05 | S12 | Support bulk Grade School payment of outstanding registrations. | V | Bulk allocation and receipt fixture |
| S12.06 | S12 | Implement the locked 30-day Grade School payment window and one-week prior student notice before applicable access enforcement. | V | Allowlist and recipient SQL regression, bulk payment, day 30 and late delivery. Hosted scheduling still requires observation |
| S12.07 | S12 | Keep institution tuition/program/material fees separate from BrightWay platform charges. | V | Independent ledger tables and totals |
| S12.08 | S12 | Use database uniqueness/idempotency to prevent duplicate charges. | V | Concurrent duplicate registration and replay |
| S13.01 | S13 | Complete Admin dashboard and permission-driven internal roles. | I | Witness dashboard capabilities across roles |
| S13.02 | S13 | Build Verification Admin, Support Admin, Billing Admin, Moderation Admin, Agent and Super Admin workspaces. | V | management-operations.database. Six role contexts, tools and revoked sessions. Billing is separately authorized during preview, human workspace acceptance pending |
| S13.03 | S13 | Add Opportunity/content oversight, reports and moderation cases. | V | management-operations.database. Four listing types, draft protection, conflicts, stale version, assignment, removal replay and audit count |
| S13.04 | S13 | Complete official BrightWay messaging controls. | V | Official actor records in messaging test |
| S13.05 | S13 | Expose operational queues and actionable metrics without turning the MVP into a full BI platform. | I | Reconcile actions and queue counts with operational staff |
| S13.06 | S13 | Ensure every sensitive action has an immutable audit trail. | V | Master §23 action and history mapping in AGENT5_READINESS.md. Fresh and restored audit-role, activation and rollback guards. Hosted privilege and retention proof remains S14.06. |
| S14.01 | S14 | Complete server-side authorization testing across users, organizations, classes, programs and Admin roles. | V | Server-side scope in AGENT5_READINESS.md. Fresh/restored tenant, issuer, class, program, D14 and Admin denial tests. Witness cards remain open. |
| S14.02 | S14 | Test 2FA, rate limiting, validation, upload security, privacy and contact visibility. | I | Verify hosted upload, scanner and rate policy |
| S14.03 | S14 | Run end-to-end tests for individual verification, organization verification, opportunities, admissions, Grade School and TVET. | V | [Six combined cases](https://github.com/eNyanforh/brightway/actions/runs/52383525163) at 1790f41 on desktop and mobile Chromium. Real Express, PostgreSQL, applicant UI and separate School, Degree and TVET fixtures. Synthetic MFA sessions, mail, evidence processing and organization profile. No hosted or supervised evidence. |
| S14.04 | S14 | Prove retry/idempotency behavior cannot duplicate billing charges. | V | Billing retry and uniqueness database test |
| S14.05 | S14 | Test realtime messaging/presence and unreliable-network behavior. | V | The messaging route test covers pending connection limits. discovery-stream.js uses a real event stream, typing changes, cancellation, reconnection and a block. Physical unreliable networks remain untested. |
| S14.06 | S14 | Validate database migrations, backup/restore, audit integrity and production configuration. | B | Hosted coordinated recovery, monitoring and staging proof required |
| S14.07 | S14 | Performance-test critical feeds, search, messaging and Campus operations. | V | [Four stages](https://github.com/eNyanforh/brightway/actions/runs/52390453944/job/162053363725) and emulated session probes. 7,400 mixed operations, zero failures or 429. Three read misses at 100 sessions. See AGENT5_READINESS.md. |
| S14.08 | S14 | Acceptance: launch-ready BrightWay MVP that preserves all locked Master Architecture rules. | B | Owner, security and institutional release signatures |
| DG.01 | DG | Dedicated staff workspace, learner-only discovery and scoped duties | V | Workspace separation and scoped delegate tests |
| DG.02 | DG | Degree admissions, registration, academic periods and progression history | I | Verify representative progression records with registrar |
| DG.03 | DG | Teaching assignments, timetable, attendance and materials | I | Observe timetable and materials with assigned lecturer |
| DG.04 | DG | Written submissions, release, corrections, frozen results and term totals | V | Immutable written work and released revisions in combined suite |
| DG.05 | DG | Supervised Phase 2–3 foundation approval before dependent work | B | Execute role cards with witnesses |
| IF.01 | IF | Enrollment-scoped fee schedules, period links, USD/LRD and invoice uniqueness | V | Scope, exact cents and duplicate issue SQL checks |
| IF.02 | IF | Partial payments, receipts, credits, reversals and cancellations | V | Ledger and reversal replay tests |
| IF.03 | IF | Relationship-scoped sponsor consent, expiry, revocation and private display | I | Witness offline limits, expiration and minor consent |
| IF.04 | IF | Reconciliation, audit retention and recovery of financial history | I | Reconcile balances and hosted restoration independently |
| IF.05 | IF | Institutional sign-off on financial and family privacy controls | B | Finance and safeguarding approval required |

## Master §32 checks in document order

- M32.1 → S02.01 S07.06 · BrightWay core works globally without Liberia-specific assumptions.
- M32.2 → S09.02–03 · Virtual Campus activation is unavailable unless the organization has a qualifying operation in Liberia and meets eligibility.
- M32.3 → S02.06 · No unverified organization is publicly operational.
- M32.4 → S05.01 · No unverified individual can bypass the API to publish public posts/comments/reposts.
- M32.5 → S06.04 · No external Opportunity application flow exists.
- M32.6 → S04.04 · Organization→individual profile views can notify the individual; organization-profile views do not notify the organization.
- M32.7 → S10.08 · Learning > My Campus is restricted to learners/students.
- M32.8 → S10.08 DG.01 · Teachers/instructors use organization context and scoped assignments.
- M32.9 → S10.07 · Grade School attendance is subject-based; absence alerts wait for final submission.
- M32.10 → S09.06 · Grade School and TVET data models are not collapsed into one fake academic structure.
- M32.11 → S12.02 · Grade School billing is $1 per officially registered student per semester.
- M32.12 → S12.03 · TVET billing is $1 per unique learner per Program/Intake duration.
- M32.13 → S12.04 · Admission acceptance alone does not create Campus billing.
- M32.14 → S10.05 · PRE_REGISTERED learners do not receive full Campus access.
- M32.15 → S01.06 · Verified names cannot be directly edited.
- M32.16 → S01.06 · Replacement photos for verified individuals are not public until approved.
- M32.17 → S01.06 · Credential verification timing and 14-day public-removal rule are implemented.
- M32.18 → S14.02 · Contact visibility is enforced by API responses.
- M32.19 → S13.06 S12.01 · Sensitive Admin and billing actions are auditable.
- M32.20 → S01.02 · Username changing is absent from the MVP.
- M32.21 → S01.03 · 2FA is present in the MVP.

