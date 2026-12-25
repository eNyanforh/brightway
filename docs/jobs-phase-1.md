# Jobs Phase 1

## Operating the workspace

Open Organization → Applications → Job recruitment. Pick a published vacancy. Primary administrators can set the capacity once for jobs missing a valid count and assign up to 50 eligible staff. Staff need application review permission and an enabled, verified membership. Choose No assignment to revoke a role. One role per person per job. Search the submitted name and use stage counts to filter. Counts cover the entire vacancy. Open an application to read the submitted profile, evidence and timeline.

| Role | Phase 1 authority |
|---|---|
| Primary administrator | Team, missing capacity, all job review actions and private notes |
| Hiring manager | All job review actions and private notes for assigned jobs |
| Recruiter | Begin review, screen, hold, resume and shortlist. Read and append private notes |
| Screening reviewer | Read assigned vacancy evidence, start review and advance to screening. No private notes or final decisions |
| Interviewer, offer approver | Assignment only. No candidate access until their scoped workflows are implemented |

Membership disablement, role promotion out of staff, or loss of review permission clears assignments. Restoring a permission requires reassignment. Submitting for a vacancy removes any team assignment and excludes the applicant from reviewing the vacancy, including an administrator. Avoid appointing a sole administrator who is also applying. Other opportunity types retain their previous scope.

## State and recovery

| Current stage | Destinations and conditions |
|---|---|
| Application received | Under review, on hold or rejected |
| Under review | Screening, on hold or rejected |
| Screening | Shortlisted, on hold or rejected |
| Shortlisted | Return to screening, final selection, on hold or rejected |
| On hold | Resume under review or reject |
| Final selection | Manager may release the place by returning to shortlist |
| Rejected or withdrawn | No staff transitions. Existing applicant withdrawal remains available until withdrawn |

All active staff transitions require the current application version and an applicant-facing message. The applicant can withdraw their own application, releasing any held selection. Decisions and notes increment the version. Stale changes return 409. Reload the application before retrying. Private notes never appear in applicant messages or events. Existing generic decision writes for jobs return 409 to prevent bypass. Use the new stage endpoint. Job submissions, assignments, decisions and pending reviews use in-app alerts. Job stage events appear in history without duplicating the platform alert.

Phase 1 reserves a vacancy at final selection because formal offers are not available yet. A selection is not an employment contract or a confirmed hire. Published counts are fixed. Invalid or missing legacy counts require a primary administrator to resolve capacity before selecting anyone else. Published application limits remain separate. Existing selections count toward capacity even when they already exceed the current limit. Reconcile these before making more selections.

### Reserved transitions for subsequent approval

The database enum reserves these values. No Phase 1 endpoint or UI may activate them. The stage constraint must be extended together with the following checks in a future release.

- Shortlisted → interview scheduled → interview completed. Recruiter schedules with assigned panel and availability. Cancel back to shortlist. Require panel evidence before a manager selects.
- Final selection → offer pending approval → offer issued. Require versioned terms and independent offer approval. Return failed approval to final selection. Reuse the reservation without double-counting.
- Offer issued → offer accepted or offer declined. Only the applicant may answer a current, unexpired version. Decline or expiry releases the reservation once. Require new approval for reissue.
- Offer accepted → hired. Hiring manager confirms start and consumes the reserved place. No automatic conversion of historic selections.

## API and release

All paths follow /api/v1/organization-workspace/:organizationId. The existing session, origin, MFA, permission and rate-limit guards apply.

- GET /recruitment with optional cursor lists accessible jobs. GET /recruitment/:id loads the roster and counts.
- PUT /recruitment/:id replaces the roster with expectedVersion, assignments of membershipId and role, and optional capacity. Use the board version, independent of listing edits.
- GET /applications accepts opportunityId, name, jobStage and cursor. GET /applications/:id returns only the current actor's allowed moves and note visibility.
- POST /applications/:id/recruitment requires expectedVersion and either MOVE with stage and message or NOTE with body. Use the application version. Job files retain the second authorization check after storage retrieval.

Back up the target and stop older writers before applying 20261225100000_jobs_pipeline. From backend run npx prisma validate, npx prisma migrate deploy, npx prisma generate and npx prisma migrate status before starting the new processes. The migration updates historical job submissions and creates an index, so rehearse lock duration on a representative copy. Drafts and non-jobs retain null stages. Historical timeline entries retain their legacy labels. Reassign job staff explicitly after upgrade. Verify the roster, application count, selected total, note privacy and one withdrawal in staging. Never restart older generic job writers against active Phase 1 data. Freeze writes and reconcile changes before restoring a pre-upgrade backup to a separate database for rollback.

## Validation and next work

Run npm ci and install Playwright Chromium. With separate disposable TEST_DATABASE_URL and distinct application URLs configured, run JOBS_LIVE=1 SCHOLARSHIP_LIVE=1 npm run test:database --workspace backend -- --migrate. The optional Chromium run uses real session checks, Express routes and PostgreSQL with isolated identities, deterministic time, fixture storage and focused React screens. It does not validate hosted storage, interactive sign-in or real delivery providers. Run ordinary regression, lint, build and audit separately.

Next phase candidates for approval are draft recovery, structured eligibility and document validation, job search filters and access reviews. Before production, confirm capacity policy, staff provisioning, retention, recovery for administrator conflicts and the accessibility of real-device workflows. No Campus, interview, formal offer or hire workflow is activated.
