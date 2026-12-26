# Opportunities development status

## Verified baseline

Scholarship selection and awards through #191 (372897d), Jobs pipeline #192 (dc811d1), discovery and application #193 (cdf5243), hiring #194 (5f3fe0e), and browser acceptance #195 (35a813b). The tested #195 head d2dbc2b and squash have identical trees. See [Jobs browser](https://github.com/eNyanforh/brightway/actions/runs/51923160874), [regression](https://github.com/eNyanforh/brightway/actions/runs/51923160899), [management](https://github.com/eNyanforh/brightway/actions/runs/51923160867) and [main](https://github.com/eNyanforh/brightway/actions/runs/51924021420).

## Current correction and continuation

Branch jobs-verification-recovery fixes a lost response generating a new command key on retry. Local Chromium passed at 390 and 1280 pixels in parallel against isolated PostgreSQL, including the administrator login, invitation link and acceptance retry. The service journey covers concurrent sweeps, reassignment and closing intake with active cases. An isolated outage drill on be846bd stopped PostgreSQL before expiry, confirmed connection failure, restarted the database and ran two fresh worker processes. Exactly one expiry record persisted. No schema changes. See the branch PR for the exact tested head and restore result.

On resume, check main push results and the open PR for this branch before writing. Resolve any failed check first. Once green and merged, continue with real attachment upload and private retrieval using isolated provider credentials. If unavailable, extend browser role coverage and independently reconcile remaining report formulas. Preserve existing verified results, record changed evidence here and keep Challenges read-only. Never use live accounts or production storage.

## Jobs acceptance matrix

Baseline from [#194](https://github.com/eNyanforh/brightway/pull/194) with later evidence below. Browser means React, Express and PostgreSQL in the test router with synthetic users and a controlled clock. Other than administrator login, sessions are seeded. Service means direct integration assertions. Partial identifies remaining checks.

| Action | Evidence | Coverage |
| --- | --- | --- |
| 1. Authenticate the organization administrator. | Partial | Administrator signs in with password and TOTP from a fresh browser context. Hosted shell and other roles remain open. |
| 2. Create a job with multiple vacancies and locations. | Browser | Publisher configured two places in Monrovia and Kakata. Discovery returned capacity two. |
| 3. Configure eligibility and screening requirements. | Browser | Publisher set skills, education, language and screening fields. Applicant declarations rendered. |
| 4. Save and recover the job draft. | Browser | Publisher cleared session storage and recovered title and specialization after reload. |
| 5. Preview and publish the job. | Partial | Studio publication persisted. Full applicant preview parity remains open. |
| 6. Discover the job through search and filters. | Browser | Applicant filtered by specialization and Bong region and found the expected job. |
| 7. Save the job. | Browser | Applicant bookmark survived reload and could be removed. |
| 8. Configure a saved search and alert. | Browser | Applicant saved Bong jobs with alerts and toggled Research alerts. Matching notice tested separately. |
| 9. Prepare multiple applications. | Partial | Service created five drafts. Applicants edited them in Chromium. |
| 10. Upload supporting documents. | Partial | Applicant uploaded and downloaded a test CV through the storage adapter. Provider validation remains open. |
| 11. Save and recover an application draft. | Browser | Applicants saved and reloaded five drafts. Cross-device recovery remains open. |
| 12. Review eligibility explanations. | Browser | Applicant reviewed changed requirements, self-reported skills and profile preview. |
| 13. Submit multiple applications. | Browser | Five explicit submissions persisted as RECEIVED. |
| 14. Assign recruitment personnel. | Partial | Administrator assigned a recruiter in the UI. Larger team configured through service. |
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
| 36. Verify expiration of another offer. | Service | Worker expired a letter. Late acceptance returned 409 and applicant history included expiration. |
| 37. Promote a reserve candidate. | Browser | Manager promoted reserve candidate after capacity release. |
| 38. Issue and accept the replacement offer. | Browser | Replacement offer approved, issued and accepted. |
| 39. Confirm successful hires. | Browser | Manager recorded two hires with start dates. |
| 40. Reconcile remaining vacancy counts. | Service | Board reported two used places. Summary showed zero free and two hires. |
| 41. Close completed recruitment. | Browser | Administrator closed the vacancy. PostgreSQL showed CLOSED. |
| 42. Verify notifications. | Partial | Interview invitation mark-read and deep link tested in the browser harness. Worker and recipient checks use PostgreSQL. |
| 43. Verify audit history. | Service | Actor, command key and action matched staff audits. Automated expiry has a separate system record. |
| 44. Verify recruitment reports and exports. | Partial | Vacancy CSV labels and values match the summary. Independent core counts and rates checked. UTC day boundaries, reversed dates, screening outcomes and shortlist timing covered. Other formulas need independent reconciliation. |
| 45. Verify applicant-facing history. | Browser | Applicant saw hire confirmation. Private assessment absent. |
| 46. Verify organization isolation and revoked access. | Service | Organization isolation, revoked membership, panel removal and immediate calendar denial. Full browser role matrix outstanding. |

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
