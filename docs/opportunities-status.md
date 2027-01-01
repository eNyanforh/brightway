# Opportunities development status

## Challenges Phase 2 — AGENT 3 active on draft #213

Private staging and physical acceptance are deferred by owner direction. AGENT 3 inherits #213 from AGENT 2 at 399827a and owns Opportunities exclusively. This candidate includes the Jobs panel regression from main 3fdc213 and tests active Challenge notice recipients, rollback and recovery after a missing object. Check the [candidate results](https://github.com/eNyanforh/brightway/pull/213/checks) before sign-off. Scholarship expiry still requires an approved policy.

The candidate extends step 42 to the offer approver’s notification through sign-in and a stale link after reassignment. It also checks Jobs publication after MFA and Scholarship draft recovery in a fresh authenticated browser context. Check #213 for results. The earlier checkpoint notes below are historical.

At 5faeeff the register has scoped evidence for 54 rows. [Integrated CI](https://github.com/eNyanforh/brightway/actions/runs/52284068925) verified role navigation, interrupted submissions, five synthetic file restores and the isolated #245 schema rehearsal. Rows 49 and 53 remain partial. See the [current handover](development/challenges-phase-2/HANDOVER.md) for release gates.

Verified main 89d6b58 includes [#212](https://github.com/eNyanforh/brightway/pull/212). [Regression](https://github.com/eNyanforh/brightway/actions/runs/52128389554) and [packaging](https://github.com/eNyanforh/brightway/actions/runs/52128389616) passed. Continue on challenges-phase-2. Check [draft PR 213](https://github.com/eNyanforh/brightway/pull/213) and latest head before writing. The populated upgrade preserved all 113 compared rows. Seven CI jobs passed at cb2e2da. The subsequent local 768px run passed using PostgreSQL and loopback S3 with private and shared evidence, image processing, profile redaction and submission opening checks. Commit c3bebbd binds team confirmations to saved content. Mobile and tablet journeys verified adding a PDF invalidates consent. Tablet checks also covered the promotion cutoff and the round-one editor cutoff. The desktop journey passed with overflow and focus checks at eight widths. AGENT 1 has added recorded qualification, per-round drafts, declarations, waitlist ordering and paged history. See [the active handover](development/challenges-phase-2/HANDOVER.md) for verification gaps. No judging or automated advancement. See the draft PR for current CI. No merge or deployment. Local disposable PostgreSQL applied 88 → 89 migrations and passed the opportunities journey. A separate 390px Chromium run recovered a waitlisted registration after reload. Loopback S3 tested private PDF bytes and staff removal. See [acceptance register and next steps](challenges-phase-2.md). Earlier checkpoint notes below remain historical.

## AGENT 3 — Opportunities MVP cross-module audit (2026-12-28)

This is an engineering evidence inventory, not a new implementation roadmap or a release certification. Main `3fdc213eaeb81a5422c6905a4f871bad313559e5`; inherited tested PR #213 `399827a272f0f7f07c751bf6338804f604ac7129`; exclusive claim `c91831dc9e5400482636afde178d3592f6d96fdb`. Scholarship #189 (c5d0232) and #191 (372897d), Jobs #192 (dc811d1), #193 (cdf5243), #194 (5f3fe0e) and Challenges #197 (8333e07) were independently checked as merged. Current draft #213 is the only current Challenges Phase 2 candidate. Do not merge historical competing #190 or obsolete UI drafts as a dependency.

| Approved workstream | Current implementation and evidence | Engineering / acceptance boundary |
| --- | --- | --- |
| Scholarships: create, publish, find and qualify | ScholarshipCreationFields, DedicatedOpportunityWizard, opportunity.service, shared scholarship-selection; 28-step release register steps 1–8; inherited integrated sign-in, seven-step creation, server draft recovery, eligibility and submitted evidence | Present; scoped automated evidence, current regression required; hosted documents and physical preview review deferred |
| Scholarships: applications, screening, assessment and interviews | ScholarshipReview, ScholarshipDashboard, assignScholarshipReviewers, assessScholarship, manageAward, confirmScholarshipInterview; steps 9–16 | Present; independent scores, capacity, concurrent attendance and reviewer scope tested |
| Scholarships: offers, acceptance, waitlist, awards and reports | scholarship-awards, ScholarshipAward, scholarshipRanking, respondToOffer, aggregate export; steps 17–28 | Present; expiry is explicitly excluded by existing approved policy. Do not copy Jobs automatic expiry into Scholarships without owner policy |
| Jobs: create, publish, discover, eligibility, applications | JobCreationStudio, JobFilters, JobEligibility, saveApplication and private file service; Jobs matrix 1–13 | Present; browser/MFA, recovery, search and eligibility tested. Manual parity, provider access and real device checks deferred |
| Jobs: recruitment, screening, interview, assessment, offers, hiring, reporting | RecruitmentBoard, Hiring, job-recruitment, hiring, hiring-query, hiring-documents; Jobs matrix 14–46 | Present; integrated panel and independent approval, retries, expiry, reserve/hire, reports, revocation and historical links. Full hosted role matrix and operational recovery deferred |
| Challenges: registration and eligibility; individual/team and waitlist | participation, competition, CompetitionFields, Participation; acceptance register 1–30 | Present; FIFO, membership, consent, capacity and reviewer tests. Reviewer assignment and coordinator scope corrections made by AGENT 3 |
| Challenges: round and project management, submissions, review, organization, notices and history | participation, competition, challenge-cleanup, Participation, history and report components; acceptance register 31–56 | Present; exactly 54 rows have scoped evidence. Rows 49 and 53 remain partial. AGENT 3 late-upload recovery fix. No judging, results, fulfillment or Phase 3 |
| Shared: discovery, saves and application dashboards | OpportunityBrowser, OpportunitiesPage, MyApplications, MyEntries, browse/saveOpportunity/myApplications/myEntries; integrated catalog checks all opportunity categories | Present; saved access and private ownership tested. MyEntries returns at most 100 newest records; paging older dashboard entries is P2 unless an MVP owner requirement establishes otherwise |
| Shared: organization, documents, permission, audit, notifications and privacy | OrganizationOpportunities/Applications, ownerWork/organizationWork, scoped service projections, versioned transactions and audit entries, private storage, no-store routes, current session/MFA; shared integration and destination tests | Present; private downloads recheck access before and after external reads, final gates remain hosted and manual. No claim that tests certify all security |
| Shared: responsiveness and accessibility | Integrated Chromium at 390/768/1280; eight editor widths and scoped axe/keyboard checks; frontend regression and lint | Automated scope only; physical devices, manual screen readers and low-bandwidth acceptance deferred |

### Gap classification

- P0 corrected: late PUT after expired uploader session could leave unqueued private bytes; reproduced in database journey before fix, then passed. P0 corrected: stale CompetitionMember alone permitted assigning a disabled/no-permission/suspended reviewer; regression requires current authority and no unsolicited notice. P0 privacy correction: coordinator projection returned individual draft names and rosters despite operational-only role. Restrict to aggregate/date reports, no individual search, history, files or commands. Preserve configuration history and registration controls. No migration or shared authentication change.
- P1 corrected: the initial listing deadline blocked existing authorized withdrawal and disqualification in an open later round. Preserve all original round-one boundaries and role checks; use the current round submission window for qualified later-round entries and disable the two UI actions at cutoff. The isolated PostgreSQL Opportunities journey reproduced the failure and passed after the fix, including unauthorized actors, both terminal states, seat release, round-specific history, rollback and the exact closing instant. No automatic judging or selection.
- P2: older MyEntries dashboard pagination and exhaustive preview/role-specific UI checks; do not build unrelated new functionality. Existing read and history scopes remain enforced. Hosted/manual verification is deferred, not waived.
- P3 or policy-dependent: judging, ranking, prize fulfillment, additional Challenge phases, automatic Scholarship offer expiration (no approved deadline/release rules).

### Coordination and release boundary

At inspection there were 55 open PRs; #213 is the active Opportunities implementation, #240–245 are Campus integration and stacked follow-ups. Latest relevant Campus #245 pin b01f1aab043bfb7b17322b947bc264a2f3296077; only shared changed path against current main is schema.prisma. A local non-mutating review composed 195 distinct models and 110 distinct migration scripts, matching shared checksums, and Prisma validation passed; this does not replace the exact-candidate populated rehearsal or full combined Campus runtime. No Campus branches modified.

Recommend owner review and explicit merge approval for #213 first once engineering gates and approved scope are reconciled, then one consolidated Campus candidate against updated main (not duplicate stacked/superseded drafts), preserving both additive Challenge migrations and all Campus migrations. Verify clean and populated rehearsal, matching migration history, full Opportunities and Campus runtime tests and shared privacy/role boundaries in isolation. Final platform gates: owner-approved private staging and recovery, provider notification/MFA/private object checks, participant/privacy and retention policy, physical and assistive-technology acceptance, real institution Campus UAT, observability and operational release review. No production access or deployment.

## Jobs and Scholarship release checkpoint

### Jobs audit reconciliation — 1 January 2027

Verified [#252](https://github.com/eNyanforh/brightway/pull/252) merged at [64ea266](https://github.com/eNyanforh/brightway/commit/64ea266c9f176251623418750f4a2923d9e45f51). [Both Node versions](https://github.com/eNyanforh/brightway/actions/runs/52934680107) and [container packaging](https://github.com/eNyanforh/brightway/actions/runs/52934680123) passed on main. The [step 40 browser runs](https://github.com/eNyanforh/brightway/actions/runs/52933526052) reconciled all seven vacancy checkpoints.

Step 43 on `jobs-audit-reconciliation` replaces a one-way existence check that could miss duplicate or misattributed audits. The [regression](../backend/test-support/hiring-audit.js) compares every hiring command in the synthetic vacancy to application versions, manager history and organization audit entries. Six focused hiring tests passed locally. The PostgreSQL service journey matched 48 human commands and one system expiry after installing 90 migrations. The browser variant closes the job differently and checks the administrator’s decision history for both a hire and an expired offer. See [candidate browser checks](https://github.com/eNyanforh/brightway/actions/workflows/jobs-browser.yml?query=branch%3Ajobs-audit-reconciliation) for per-width evidence. No product, schema or permission changes.

After the step 43 candidate and main checks pass, continue with step 5. Compare the existing job preview against published detail for locations, work arrangement, compensation, eligibility and deadline at mobile and desktop widths. Keep hosted recovery, physical devices and real R2 validation separate. Scholarship offer expiry remains blocked on owner policy.

### Jobs vacancy reconciliation — 31 December 2026

[Main a686655](https://github.com/eNyanforh/brightway/commit/a686655bd6d5189a5336b4495734bd4c00f24267) includes [#247](https://github.com/eNyanforh/brightway/pull/247). Both [Node regressions](https://github.com/eNyanforh/brightway/actions/runs/52709273649) and [packaging](https://github.com/eNyanforh/brightway/actions/runs/52709273692) passed. No open PR covered step 40.

The recruitment board previously called every allocated place “selected” even after hiring. Branch `jobs-vacancy-reconciliation` separates places held for candidates, hires and remaining places. Only confirmed hires can fill a vacancy. The [journey](../backend/test-support/hiring-journey.js) checks seven committed states against independent PostgreSQL counts. Local checks passed six hiring tests, five focused frontend tests and the service journey on a fresh database with 90 migrations. See the [branch checks](https://github.com/eNyanforh/brightway/actions/workflows/jobs-browser.yml?query=branch%3Ajobs-vacancy-reconciliation) for Chromium results at 390, 768 and 1280 CSS pixels. No changes to allocation rules, permissions, storage or schema.

### Jobs offer expiry — 29 December 2026

[Main 1cfd5d9](https://github.com/eNyanforh/brightway/commit/1cfd5d919ea266fb37a0f43d4b46a7d13522dafa) passed [regression](https://github.com/eNyanforh/brightway/actions/runs/52306898565) and [packaging](https://github.com/eNyanforh/brightway/actions/runs/52306898575). It includes [#239](https://github.com/eNyanforh/brightway/pull/239) and [#213](https://github.com/eNyanforh/brightway/pull/213). The approver sign-in and stale assignment journey is already in main.

Branch `jobs-offer-expiry-boundary` fixes a race where withdrawing an application after its offer expired could cancel pending expiry processing. At the deadline the applicant and hiring manager see the expired outcome on a fresh read. No response or withdrawal can overwrite it. The worker still owns capacity release and history. [Step 36 regression](../backend/test-support/hiring-journey.js) covers the last millisecond, exact cutoff, delayed processing and duplicate sweeps. Local isolated PostgreSQL and Chromium at 390 and 1280 CSS pixels verified the expiry view before processing and the notification and timeline after MFA. Six backend unit checks and seventeen focused frontend checks passed. See the corrective PR for exact-head results. No schema or worker configuration change.

[PR 200](https://github.com/eNyanforh/brightway/pull/200) follows [#199](https://github.com/eNyanforh/brightway/pull/199), verified main 8cff9aa. See [release evidence, all 28 Scholarship steps, performance, storage configuration and PowerShell recovery](jobs-scholarship-release.md). This checkpoint supersedes earlier Jobs continuation notes. The PR records exact candidate checks and merge status. Production remains on hold. No recurring work is required.

[PR 200](https://github.com/eNyanforh/brightway/pull/200) merged as 6bde6f6. The tree matched tested 425f0d2. [Regression](https://github.com/eNyanforh/brightway/actions/runs/52097257097) and [packaging](https://github.com/eNyanforh/brightway/actions/runs/52097257090) passed on main. Chromium at 430px with loopback S3 and PostgreSQL passed CV replacement, in-flight revocation and Scholarship evidence recovery. Actual Cloudflare R2 remains unverified.

Staff return follow-up on opportunities-staff-return fixes login falling back to Explore for review, vacancy, hiring and hiringJob links. Only the exact applications route and one supported UUID parameter survive login. Access still requires current server authorization. Local checks passed 21 focused tests and a 360px Chromium reviewer journey from expired cookie through password and TOTP to the assigned assessment. A separate supplemental applicant check confirmed HTTP 401, login and recovery of the interview after MFA. These checks do not cover every hosted destination.

[PR 212](https://github.com/eNyanforh/brightway/pull/212) also preserves an open Jobs report when a new date filter arrives. Only the export control resets so the prior request cannot be reused. The regression opens the report before applying dates and verifies the resulting count and CSV. An earlier organization setup test tried to edit before focus was established. It now verifies dialog focus, and a separate test checks that the private review stays behind required setup. All 33 focused login, redirect and setup tests passed locally.

### Jobs panel access after revocation

Verified [#212](https://github.com/eNyanforh/brightway/pull/212) merged at [89d6b58](https://github.com/eNyanforh/brightway/commit/89d6b58adeecd58539b4b12ea2dc937d3560c6b6). Both Node versions in [main regression](https://github.com/eNyanforh/brightway/actions/runs/52128389554) and [packaging](https://github.com/eNyanforh/brightway/actions/runs/52128389616) passed.

The [Jobs journey](../backend/test-support/hiring-journey.js) now follows an interview assignment in the application shell from an expired session through password and TOTP. The owner removes the interviewer from the vacancy while the case is open. The same session must receive 403 on the next calendar request, lose the private details on refresh and see an unavailable assignment when reopening the historical notification. Read state is checked in PostgreSQL. Revocation cannot recall downloaded files or erase information already viewed.

Local synthetic Chromium at 390px passed the original live revocation sequence. At 1280px the expanded sequence also denied a cross-organization calendar request and verified the read and reopen path. Both used fresh PostgreSQL databases with all 88 migrations and test storage. See the jobs-live-panel-access PR for the exact commit and full three-width results. No runtime, schema or workflow changes.

The approver sign-in and reassignment follow-up was integrated in #213. Isolated R2 credentials and hosted recovery are still outstanding. Scholarship offer expiry remains blocked pending an approved deadline and release policy.

## Verified baseline

Scholarship selection and awards through #191 (372897d), Jobs pipeline #192 (dc811d1), discovery and application #193 (cdf5243), hiring #194 (5f3fe0e), and browser acceptance #195 (35a813b). The tested #195 head d2dbc2b and squash have identical trees. See [Jobs browser](https://github.com/eNyanforh/brightway/actions/runs/51923160874), [regression](https://github.com/eNyanforh/brightway/actions/runs/51923160899), [management](https://github.com/eNyanforh/brightway/actions/runs/51923160867) and [main](https://github.com/eNyanforh/brightway/actions/runs/51924021420).

## Jobs private CV and session recovery

Verified base [8333e07](https://github.com/eNyanforh/brightway/commit/8333e0776403bf189a8bcac2a755c38b1c14b52d) includes [#196](https://github.com/eNyanforh/brightway/pull/196) (07d457c). Both [main regression](https://github.com/eNyanforh/brightway/actions/runs/52008831268) and [packaging](https://github.com/eNyanforh/brightway/actions/runs/52008831298) passed. Branch `jobs-private-cv-recovery` changes tests only. The Jobs browser workflow runs the new checks at 390, 768 and 1280 CSS pixels. Use the PR checks for the exact candidate and results. No schema, dependency, production storage or runtime change.

[CV journey](../backend/test-support/job-cv-journey.js) uses the real PDF worker, React forms, login with password and TOTP, Express and PostgreSQL. The applicant creates a draft from the vacancy, uploads two revisions and verifies each download byte for byte. A fresh Chromium context signs in, checks four restored eligibility declarations, the replacement CV and unchecked sharing consent, then submits. A separately authenticated screening reviewer downloads the submitted document. A deterministic hook disables membership after the subsequent object read and before the final authorization check. The same session receives 403 in flight and 403 on the next request without another object read. The applicant retains access.

The local desktop run used S3rver 3.7.1 with synthetic credentials on loopback. The mobile run and CI use in-memory object storage. To reproduce the local storage mode, start an empty disposable S3rver on 127.0.0.1 port 45679 with buckets `bw-files` and `bw-media` and its built-in test credentials. With a migrated disposable TEST_DATABASE_URL, run `node --test test/opportunities.database.test.js` from backend with NODE_ENV=test, JOBS_LIVE=1, HIRING_LIVE=1, HIRING_WIDTH=1280 and COMPETITION_LOCAL_S3=1. Never use live data or provider secrets in this harness.

## Jobs report reconciliation

Verified [#198](https://github.com/eNyanforh/brightway/pull/198) at c1cf0a7 with [main regression](https://github.com/eNyanforh/brightway/actions/runs/52085750693) and [packaging](https://github.com/eNyanforh/brightway/actions/runs/52085750551) green. No isolated R2 credentials available. Provider checks for step 10 remain open.

Branch `jobs-report-reconciliation` adds a [second cohort](../backend/test-support/hiring-report.js) to the service and browser suites. Expected outcomes are independent of the aggregate SQL. Three submissions across five places yield two shortlists after 12 and 36 hours, one early rejection, one attendance and one no-show. Only the first job is assigned to the manager. Compare the empty date range with the zero-conversion cohort. The original two hires check elapsed days and completion. See the PR for exact head and CI results. No runtime or migration changes.

Next, check main and the PR results. Resolve failures before continuing. With isolated R2 credentials, exercise private retrieval, replacement cleanup and recovery. Otherwise verify step 42 notification navigation through the full signed-in shell, including a revoked destination. Keep hosted and physical-device checks separate.

## Historical #196 checkpoint

Branch jobs-verification-recovery fixes a lost response generating a new command key on retry. Local Chromium passed at 390 and 1280 pixels in parallel against isolated PostgreSQL, including the administrator login, invitation link and acceptance retry. The service journey covers concurrent sweeps, reassignment and closing intake with active cases. An isolated outage drill on be846bd stopped PostgreSQL before expiry, confirmed connection failure, restarted the database and ran two fresh worker processes. Exactly one expiry record persisted. No schema changes. See the branch PR for the exact tested head and restore result.

## Jobs acceptance matrix

Baseline from [#194](https://github.com/eNyanforh/brightway/pull/194) with later evidence below. Browser means React, Express and PostgreSQL in the test router with synthetic users and a controlled clock. MFA is exercised for each recruitment role in selected visits. Other sessions are seeded. Service means direct integration assertions. Partial identifies remaining checks.

| Action | Evidence | Coverage |
| --- | --- | --- |
| 1. Authenticate the organization administrator. | Partial | Administrator, recruiter, screening reviewer, applicant, interviewer, hiring manager and approver use password and TOTP in selected visits. Hosted login remains open. |
| 2. Create a job with multiple vacancies and locations. | Browser | Publisher configured two places in Monrovia and Kakata. Discovery returned capacity two. |
| 3. Configure eligibility and screening requirements. | Browser | Publisher set skills, education, language and screening fields. Applicant declarations rendered. |
| 4. Save and recover the job draft. | Browser | Publisher cleared session storage and recovered title and specialization after reload. |
| 5. Preview and publish the job. | Partial | Drawer title and overview compared with published data. Full visual parity remains open. |
| 6. Discover the job through search and filters. | Browser | Applicant filtered by specialization and Bong region and found the expected job. |
| 7. Save the job. | Browser | Applicant bookmark survived reload and could be removed. |
| 8. Configure a saved search and alert. | Browser | Applicant saved Bong jobs with alerts and toggled Research alerts. Matching notice tested separately. |
| 9. Prepare multiple applications. | Browser | Five applicants now start on job detail, save through the UI and reload their drafts. The test reads each new draft ID from the service. |
| 10. Upload supporting documents. | Partial | Generated PDFs checked with the production worker and private downloads. Local S3-compatible storage exercised. Actual R2 remains open. |
| 11. Save and recover an application draft. | Browser | Five drafts reloaded. Fresh signed-in browser recovered eligibility and replacement CV. Physical devices remain untested. |
| 12. Review eligibility explanations. | Browser | Applicant reviewed changed requirements, self-reported skills and profile preview. |
| 13. Submit multiple applications. | Browser | Five explicit submissions persisted as RECEIVED. |
| 14. Assign recruitment personnel. | Browser | Administrator saves eight assignments across all five staff roles. Board is read back by membership. |
| 15. Screen applicants. | Browser | Staff advanced applications into screening and confirmed feedback. |
| 16. Add private recruitment notes. | Browser | Recruiter persisted a private note. Screening user could not see it. |
| 17. Shortlist candidates. | Browser | Four applicants reached SHORTLISTED. |
| 18. Reject one applicant. | Browser | Fifth applicant reached REJECTED. |
| 19. Schedule individual and panel interviews. | Browser | Admin scheduled a phone interview and replaced it with a two-person panel. Service rejected overlap. |
| 20. Confirm an interview. | Browser | Applicant confirmed and saw the updated status. |
| 21. Request and approve rescheduling. | Browser | Applicant requested a different time. Admin rescheduled for 11 am Monrovia and applicant confirmed. |
| 22. Record attendance and interview completion. | Browser | Administrator completed the confirmed round after the clock advanced. |
| 23. Submit independent panel assessments. | Browser | Independent scores 86 and 80. Peer comments absent from second panelist projection. |
| 24. Correct an assessment through the authorized workflow. | Browser | Manager reopened with a reason and reviewer resubmitted. Both actions retained. |
| 25. Compare candidates. | Browser | Two named candidates in descending order at 93 and 83, verified in response and UI. |
| 26. Recommend final selections. | Browser | Manager recorded selection. Service refused premature selection. |
| 27. Place a candidate on reserve. | Browser | Manager reserved one candidate. Service blocked promotion while all places were allocated. |
| 28. Draft employment offers. | Browser | Administrator saved partial and complete terms. Service refused incomplete approval request. |
| 29. Return one offer for revision. | Browser | Approver returned proposal. Administrator edited and resubmitted. |
| 30. Approve revised offers independently. | Browser | Separate approver authorized issuance. Service denied self-approval. |
| 31. Generate and issue PDF offer letters. | Browser | Four issued letters recorded. Repeated issue key returned the existing version. |
| 32. Download and inspect offer documents. | Browser | Candidate downloaded PDF. Service checked PDF header and denied panel access. International test letter separately rendered and extracted. |
| 33. Request clarification on an offer. | Browser | Candidate recorded clarification request before accepting. |
| 34. Accept one offer. | Browser | Drop the response after commit, retry unchanged and verify one acceptance record. |
| 35. Decline another offer. | Browser | Candidate refusal released a place. |
| 36. Verify expiration of another offer. | Browser and PostgreSQL | Password and MFA, expired controls before sweep, notification to timeline after sweep, exact cutoff, late response and withdrawal denied, one expiry record after two sweeps. |
| 37. Promote a reserve candidate. | Browser | Manager promoted reserve candidate after capacity release. |
| 38. Issue and accept the replacement offer. | Browser | Replacement offer approved, issued and accepted. |
| 39. Confirm successful hires. | Browser | Manager recorded two hires with start dates. |
| 40. Reconcile remaining vacancy counts. | Service and browser regression | Compare the board to PostgreSQL after decline, before and after the expiry sweep, after reserve promotion and issuance, after each hire and after closure. See the step 40 checkpoint for run evidence. |
| 41. Close completed recruitment. | Browser | Administrator closed the vacancy. PostgreSQL showed CLOSED. |
| 42. Verify notifications. | Partial | Interview invitation read, click and reload tested in the shell. Panel and offer approval assignments recovered through MFA. Expiry notice opens the correct application. A historical notice opened after removal stays unavailable. Hosted delivery across every kind remains open. |
| 43. Verify audit history. | PostgreSQL and browser regression | Match versions, actors, keys, actions, stages, applications and organizations. Check duplicate issuance, manager history, restricted views and the system expiry exception. See the step 43 checkpoint for evidence. |
| 44. Verify recruitment reports and exports. | Partial | Vacancy CSV labels and values match the summary. Independent core counts and rates checked. UTC day boundaries, reversed dates, screening outcomes and shortlist timing covered. The second cohort covers timing, no-shows, capacity, scope and empty reports at the service layer. Date-filtered multi-vacancy CSV checked through Chromium. Hosted shell remains open. |
| 45. Verify applicant-facing history. | Browser | Applicant saw hire confirmation. Private assessment absent. |
| 46. Verify organization isolation and revoked access. | Partial | Service checks cover organization isolation, membership and panel removal, and calendar denial. Live screening reviewer session loses access during CV download. Panel calendar access denied across organizations and immediately after removal in the same authenticated session. Refresh clears the case. Full hosted role matrix outstanding. |

## Scholarship and release gates

| Feature | Evidence and limits |
| --- | --- |
| Creation and publication | Seven-step live wizard covers a fixed award and required evidence. |
| Application, screening and selection | Database regression and seeded browser flows. External storage, processing and full hosted navigation remain open. |
| Interviews, scoring, offers, waitlist, awards and reports | See [award integration coverage](scholarship-awards.md) and [screening](scholarship-selection-phase-1.md). Run service and live tests separately. Reconcile staging delivery and access before release. |

See [audit and performance measurements](jobs-audit-194.md) and [local migration, backup and restore](jobs-phase-3.md). Still required before production sign-off are hosted authentication, provider recovery, outage and restart under load, international shaping beyond available fonts, representative data and network performance, real devices, keyboard and screen reader review. Synthetic results alone do not establish readiness. Preserve expired and accepted decisions during recovery. Review retention and independent approval policy with the owner.

## Challenges Phase 1 · owner-authorized branch

Base 07d457c includes #196. The jobs-verification-recovery continuation above is historical. All six #196 PR jobs and three main jobs passed. No change to scheduled automation scope. Challenges work remains manual and requires a separate audit and explicit merge approval.

Branch challenges-phase1 implements structured competition settings, participation and deadlines, staff assignments, revision consent, reporting of registration counts, private autosave and in-app notifications. See [implementation, validation and limitations](challenges-phase-1.md). Local isolated PostgreSQL migrated from 87 to 88 and preserved a marker. Browser and service evidence is split by acceptance step in the report. Check the PR head and Actions before resuming. Resolve any regressions, then validate the hosted shell and storage in an isolated environment. Keep the PR unmerged. Phase 2 team rosters and private multiround submissions remain out of scope.

[Draft PR #197](https://github.com/eNyanforh/brightway/pull/197) is the continuation point. At 2243062, 77 isolated database tests, both integrated browser widths, 480 frontend tests, production builds and audits passed. A populated upgrade preserved a pre-existing Challenge and backfilled a revocable manager role. The broader browser suite found a description-label collision. Both unchanged composer scenarios passed locally after the cover alternative-text label was clarified. Use the exact head results on the PR for the final CI record.

### Challenges audit continuation

PR #197 remains a manual draft. Base 07d457c, prior head d3efaaf, corrective code 44a425a. The follow-up adds axe checks, a desktop Explore navigation regression and the Windows runbook. See [audit matrix](challenges-phase-1.md#audit-findings-against-d3efaaf). Reconfirm the exact head and its seven jobs on GitHub before resumption. Local database regression passed 77/77. The full shell used an isolated photo adapter after a missing provider caused 503 responses. Next verify isolated R2, interrupted requests and worker recovery, remaining visibility and role cases, and physical accessibility. Keep Phase 2 and merge blocked pending review and explicit approval.

### Phase 1 release candidate after 259677a

[PR #197](https://github.com/eNyanforh/brightway/pull/197) records the tested head, merge decision and main checks. See [36 acceptance steps, storage setup, remaining staging checks and measurements](challenges-phase-1.md#final-release-verification-for-pr-197). Recovered media, stale tabs, revocation, approval, discovery and notification processing have additional coverage. Local S3-compatible validation and full desktop navigation passed. Discovery query count fell from 89 to 9 per 20-result page. No schema delta since migration 88. Merge authorization is conditional on all checks and no unresolved blockers. After merge, verify main and prepare the Phase 2 roadmap only. No implementation until approval. No deployment or production operations.
