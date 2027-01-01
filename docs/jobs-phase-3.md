# Interviews, employment offers and hiring

## Operating the workspace

Organization → Applications → Interviews and employment offers shows the current user's assignments. Job recruitment still manages staffing, capacity, screening and initial shortlists. Candidates open My applications → application details → Interviews and employment offers. Refresh after another user changes the case. New staff permissions take effect on the next request.

| Actor | Access |
| --- | --- |
| Primary administrator | Non-conflicted vacancies, scheduling, panel summaries, decisions, templates, approval subject to independence, issuance, hire and closure |
| Hiring manager | Assigned vacancies, scheduling, submitted summaries, decisions, independent approval request, issuance, hire, reporting |
| Recruiter | Assigned scheduling, attendance and own assessments when on panel |
| Screening reviewer | Existing screening workspace only |
| Interviewer | Assigned rounds, own draft and assessment only |
| Offer approver | Assigned proposals, approval or reasoned return or denial |
| Candidate | Own invitations, issued letters, responses and public application events |

A submitted application excludes staff from the entire vacancy. Assignment and organization review permission are rechecked. Panelists cannot inspect other panelists' private drafts. Managers read submitted assessments. An independent offer cannot be approved by the selector, author or proposer. Only a primary administrator can disable independence in a draft. Approval is always required. Assign an independent approver before requesting it.

## State and data

1. Shortlist → invite → candidate confirms, requests another time or declines. Scheduling a replacement preserves the prior appointment. Cancellation, decline and absence return to the shortlist. Completion requires confirmation and reaching the start time. Enter local time with a named IANA zone. UTC calendar downloads are private. Nonexistent local times are invalid. Avoid ambiguous clock-change hours.
2. Completed interview → weighted assessment per panelist → optional further rounds. The next form reuses the prior rubric or a rubric from the same vacancy. Weights must total 100. The displayed comparison uses submitted assessments only, averaged without an automatic decision. Reopening requires a reason and the prior submission remains in the record log.
3. Managers select or reserve. Promotion and selection require available capacity. The reserve flag does not allocate a place. Selection through confirmed hire consumes one place. Drafts can be incomplete. Submission for approval validates terms and PDF rendering. Approved → issued → accepted → hire with a start date. A return allows revision. Replacing an issued letter supersedes it. Older issued PDFs remain accessible to their candidate and managers. A proposal withdrawn before issue returns to draft. Issued offer withdrawal, expiry, decline and application withdrawal release capacity. Closing a fully hired published job is a deliberate manager action.
4. No employment profile is published. The letter and response are separate from an executed employment contract and certified digital signature.

### Offer deadline and reporting

At or after the issued offer deadline, the server blocks responses and application withdrawal, even before the worker commits expiry. A fresh applicant or authorized hiring read shows expiry without creating an event. A tab already displaying a letter may require a refresh. The worker records the system event, notifies the candidate and releases capacity. Capacity and historical reporting therefore reflect the committed state until that transaction completes.

The stored stage `OFFER_DECLINED` includes expired offers, employer withdrawals and candidate refusals. The grouped report and CSV label is now **Stage · Offer closed** (previously **Stage · Offer declined**). Use **Declined** for actual refusals and **Expired** for system expiry. The stage code and filtering API are unchanged. Applicant lists and details receive an optional `offerOutcome` without private case data. Scholarship policy is independent.

The API uses the existing authenticated opportunity router. Organization requests have the /organization-workspace/:organizationId prefix. GET /hiring under that prefix accepts page (one-based), job (opportunity ID), start and end (inclusive UTC submission dates) and tab (All, Interviews, Assessments, Approvals, Offers, Reserve, Hires or Comparison). It returns items (up to 25), page, more, jobs and summary. The report covers managed jobs matching the vacancy and date filters across all pages and tabs. Comparison orders candidates by the unrounded mean of finalized scores. Interview pages use ascending appointment time. Changing filters resets pagination. Reload after concurrent changes because offset pagination does not freeze the dataset. GET /applications/me/:id/hiring returns the candidate projection. POST /applications/me/:id/hiring (with or without organization prefix) accepts key (fresh UUID per logical action), expectedVersion, action, message and params. Reuse a key only for the same action. The current application version guards competing decisions. GET /applications/me/:id/hiring/:doc and /applications/me/:id/calendar/:round are authenticated downloads. None of the case JSON or PDF fields enter general application selects.

JobCase stores the current projection, time interval, participants and indexed next deadline. HiringRecord keeps command history, immutable submitted and accepted evidence and issued PDF bytes in PostgreSQL. Updates are blocked by a trigger. Application deletion cascades, so retention and backup policies must cover these tables. JobLetterTemplate contains organization text defaults without salary amount, start or expiry. Avoid personal details in reusable terms. Staff decisions use organization audit records. System expiry is logged as a hiring record and notification. Existing candidate events omit internal notes and scores.

The API server scans 100 due cases at startup and every minute. Organization and opportunity locks serialize competing workers with interactive decisions. Reminder state and unique recipient keys commit with the notification. A failed case is retried on a later sweep. The server checks expiration on commands even before the worker processes a deadline. The application must keep an API process running. Monitor failed sweeps and overdue rows. No external email or meeting provider is invoked.

## Local changes and rollback

Start at the repository root with a clean worktree. Check both backend/.env URLs and exported variables. Stop local writers. Use a local PostgreSQL database only. The following Bash example assumes local libpq authentication and a database named brightway. Change local names if necessary. Keep dumps outside the repository.

```bash
git status --short
git fetch origin
git switch main
git pull --ff-only origin main
export LOCAL_PG_URL='postgresql://localhost:5432/brightway'
export DATABASE_URL="$LOCAL_PG_URL" DIRECT_URL="$LOCAL_PG_URL"
umask 077
export DUMP="$HOME/brightway-$(date +%Y%m%d-%H%M%S).dump"
pg_dump --format=custom --file="$DUMP" "$LOCAL_PG_URL"
pg_restore --list "$DUMP" >/dev/null
npm ci
cd backend
npx prisma validate
npx prisma migrate status
```

Review pending changes. Stop for failed or diverged migration histories. On main apply 20261225100000_jobs_pipeline, 20261225150000_job_discovery, 20261225180000_job_catalog and 20261225210000_hiring in order if pending. Prisma deploy applies all pending migrations in order. After confirming the dump and expected migration list run from backend:

```bash
npx prisma migrate deploy
npx prisma generate
npx prisma migrate status
```

Main at 35a813b includes migration 87 (20261225210000_hiring). It changes the job stage checks and capacity trigger and adds three tables. Test the validation lock on representative data and apply before updated API startup. Stop old writers during cutover.

To restore into a new local database after stopping writers, use the same shell with DUMP defined. Choose a fresh destination and stop if creation fails.

```bash
createdb -h localhost -p 5432 brightway_restored &&
pg_restore --exit-on-error --no-owner --dbname=postgresql://localhost:5432/brightway_restored "$DUMP"
export DATABASE_URL='postgresql://localhost:5432/brightway_restored' DIRECT_URL='postgresql://localhost:5432/brightway_restored'
git switch main
npx prisma generate
npx prisma migrate status
```

Use the revision matching the backup. Verify counts, documents and known applications and reconcile intervening writes before switching services. Never reset a shared database. Rollback to old code alone cannot interpret new hiring decisions.

## Evidence and release limits

Run npm test, npm test -w frontend, npm run build, npm run lint -w frontend and npm audit at the root. With an isolated migrated TEST_DATABASE_URL and Chromium installed run from backend:

```bash
JOBS_LIVE=1 SCHOLARSHIP_LIVE=1 node --test --test-concurrency=1 test/*.database.test.js
```

The integration journey uses synthetic sessions, a deterministic clock, real Express, Chromium and PostgreSQL. It tests four applicants, two places, simultaneous transitions, rescheduling, independent review, offer PDF access, expiry, reserve promotion and closure. The live browser subset covers invitation response, assessment drafting, PDF download and reporting. Other decisions are service-level assertions. Legacy attachment tests use test storage. Issued offer bytes use the actual database. The separate Playwright regression suite uses HTTP fixtures.

For the browser variant run this command separately from backend with an isolated, migrated TEST_DATABASE_URL.

```bash
JOBS_LIVE=1 HIRING_LIVE=1 HIRING_WIDTH=390 node --test test/opportunities.database.test.js
```

Use HIRING_WIDTH=1280 for desktop. This run uses real React, Express and PostgreSQL with interactive administrator sign-in, other seeded sessions and test file storage. Five drafts are initialized through the service. Browser actions then save, reload, submit, screen, shortlist four applicants and reject one. Hiring controls cover rescheduling, two independent assessments, correction, return for revision, approval, issuance, responses, promotion and closure. The service variant retains simultaneous request checks. Run both. HIRING_CAPTURES can point to a local directory for screenshots of synthetic data only.

Offer generation uses Helvetica with embedded subsets of OFL Noto Sans and Noto Sans SC from npm for supported fallback glyphs. Unsupported code points block submission for approval. Test any additional writing systems and complex shaping before rollout. Templates support text letterhead. A calendar agenda and ICS downloads are available.

See [the audit](jobs-audit-194.md) for measurements and release limits. Keep an API process running for scheduled processing. Alert on sweep errors, overdue JobCase.due timestamps and a growing backlog. Recheck suspended organizations before resuming delivery. Do not replay staff commands manually to recover reminders.

## Continuous browser validation

The [step 43 check](../backend/test-support/hiring-audit.js) starts at each application’s post-screening version. In this fixture only hiring commands advance those versions. For each version, compare the immutable command to the administrator and hiring manager timelines. Order by version because timestamps can coincide. Each human command, including an applicant response, has exactly one matching organization audit entry. The worker writes one system expiry without assigning it to a person. Audit metadata contains only the key and resulting stage. A double delivery must return the same issued version. Reusing the key for a different actor, action or application must fail.

The service journey closes intake early and races commands. The browser journey closes the filled vacancy, checks the internal history for the hire and expiry in the application shell and verifies the applicant sees the start date without the internal history. The browser and service action totals can therefore differ. These checks cover the synthetic vacancy through closure. They do not establish long-term retention or hosted recovery.

The Jobs browser acceptance workflow runs separate pull-request jobs at 390, 768 and 1280 CSS pixels. Each uses a fresh PostgreSQL 16 service and the locked Playwright Chromium version. Run the opt-in command above with each HIRING_WIDTH to reproduce locally. The ordinary database checks retain the concurrent service path.

The recruitment board shows totals for the entire vacancy even when the applicant list is filtered. Final selection and pending, issued or accepted offers hold places until release or hiring. A reserve candidate consumes no place until promotion. At expiry the worker releases the place when it commits the expired outcome. Hiring converts a held place into a confirmed hire without consuming a second place. Only confirmed hires count toward the “All positions filled” indicator. Historical jobs without a capacity show neither remaining places nor a filled indicator. Step 40 compares the signed-in administrator’s view with direct counts of submitted applications in PostgreSQL at seven points, including both sides of the expiry sweep.

The comparison scenario scores two candidates at 93 and 83. It checks identity and ordering in both the manager response and the rendered workspace. Scoring does not select or hire a candidate. The report scenario selects the synthetic vacancy, reads the downloaded CSV, matches every label and value against the authorized summary, and independently verifies core counts and rates against the expected decisions. This comparison does not validate every reporting formula. Synthetic sessions and attachment storage remain in use.

See [current acceptance evidence](opportunities-status.md). An unchanged retry of the latest hiring command in a mounted workspace reuses the command key until success. Reloading fetches persisted state. Review the current record before repeating a decision after navigation. The desktop CI job checks a logical backup in its disposable database container by restoring into a fresh database and comparing a probe and completed migration checksums. This cannot verify external documents or recovery time on a production-sized database.

The report uses inclusive UTC submission dates. Screening completed counts distinct applications that entered screening and later reached either shortlist or rejection. Early rejections without screening do not count. The shortlist rate uses all applications in the cohort. Average time to shortlist uses the first shortlist event and excludes invalid historical negative intervals. Stage changes use the same service clock as submission.
