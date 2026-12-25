# Job creation, discovery and eligibility

## User journeys

Choose Job in the existing organization studio. A new listing has one recovery buffer per author and organization. Start a job again to recover it. A draft in the tab is retained when storage or the server is unavailable. Conflicting saves pause server autosave. Complete the four steps to create the managed listing. Pause a listing to edit it. Phase 1 locks on published questions, required documents and vacancy counts still apply.

Open Opportunities → Job Vacancies. Apply filters before saving a search. The query string preserves search state on back navigation. Saving an individual job on its detail page is independent of alerts. Enable in-app alerts per saved search. Removing a search stops future matches. A recipient gets at most one alert for a given job, including republication. Alerts do not retroactively scan old jobs.

The application form collects self-declarations alongside the existing answers and uploads. A negative mandatory answer prevents submission and keeps the draft editable. Unsure and preferred answers do not reject or rank anyone. The hiring team sees the submitted declarations separately from verified credentials. A changed job version requires new declarations. Preview the profile, review attachments and answers, and consent to sharing before submitting. A draft holds no vacancy. Withdrawals release the application limit under the existing organization and vacancy locks.

## Contracts and data

- GET and PUT /api/v1/organization-workspace/:organizationId/job-editor-draft require management authority. PUT takes expectedVersion and draft. A null draft clears the payload while keeping a version tombstone.
- GET and POST /api/v1/job-searches use the signed-in account. POST accepts a unique name, filters and alerts. PUT /api/v1/job-searches/:id takes expectedVersion and alerts. Null deletes. Limit 30 per account.
- GET /api/v1/opportunities?type=JOB accepts q, category, specialization, organization, country, region, city, mode, employment, education, experience, minPay, maxPay, currency, period, postedDays, deadlineBy, sort, saved, following and cursor. Region includes county or state. Workplace filters apply to one location. Country-only searches include eligible remote positions. Pay ranges must overlap in the same currency and period. Deadline dates include the whole UTC day. Posted age uses initial publication. Sorting uses rank or publication/deadline time with creation time and ID as tie breakers. Pages contain up to 20 results.
- GET /api/v1/job-application-profile uses the authenticated profile snapshot service. Existing application PUT accepts jobDeclarations and both optimistic versions. Never store private documents in search or listing JSON. Existing authenticated file upload and download routes control file access.
- JobPublication records the published terms per listing version in the publishing transaction alongside audit and notifications. Previous published listings receive their current version only. Older terms cannot be reconstructed. Historical applications retain their original snapshots. Jobs without eligibilityVersion continue accepting legacy applications. Studio jobs use version 1. Submitted applications enter RECEIVED.
- Matching uses the same PostgreSQL function for search and alerts. Partial indexes cover published dates and enabled alerts. Arbitrary substring and JSON conditions can require scans. Benchmark with realistic listing and subscription counts before rollout. Alert fan-out runs synchronously within publication and should be monitored for transaction timeouts.

## Local upgrade

Use Node and npm versions supported by the root manifest. Configure backend/.env with DATABASE_URL and DIRECT_URL pointing to the same isolated local database. For pg_dump export a compatible local libpq URL without Prisma-specific parameters as LOCAL_PG_URL. Stop local writers first.

```sh
git status --short
npm ci
cd backend
npx prisma validate
npx prisma migrate status
pg_dump --format=custom --file=before-jobs.dump "${LOCAL_PG_URL:?local database required}"
pg_restore --list before-jobs.dump
npx prisma migrate deploy
npx prisma generate
npx prisma migrate status
```

Review pending migrations before deploy. The first status may exit nonzero for pending migrations. Resolve divergence or failed migrations first. Keep dumps outside source control. Apply 20261225100000_jobs_pipeline, then 20261225150000_job_discovery, then 20261225180000_job_catalog. The final migration adds an inline SQL table function for discovery and notifications, retaining the scalar interface for older processes. The discovery migration adds nullable application fields, draft, search and publication tables, the matching function and indexes. Schedule the index builds and publication backfill during a quiet window. Apply the schema before starting updated services. Check legacy assignment access as described in jobs-phase-1.md.

For a local rollback, stop writers, preserve the current database, create a separate empty database and restore with `pg_restore --exit-on-error --no-owner --dbname="${LOCAL_RESTORE_URL:?empty local database required}" before-jobs.dump`. Check row counts and snapshots before switching both local URLs and regenerating the client from the previous revision. Reconcile post-backup writes separately. Do not reset shared databases.

## Validation

Run npm test, npm test -w frontend, npm run lint -w frontend, npm run build and npm audit from the root. On a migrated disposable PostgreSQL database with TEST_DATABASE_URL set, run from backend with Chromium installed:

```sh
JOBS_LIVE=1 SCHOLARSHIP_LIVE=1 node --test --test-concurrency=1 test/*.database.test.js
```

Set CHROMIUM_PATH for a custom executable. The live harness uses actual React pages, session cookies, Express and PostgreSQL with synthetic identities and an isolated in-memory file adapter. It does not certify a hosted object store, map provider, or production delivery. Browser regression fixtures run separately with npm run test:browser -w frontend. Interview scheduling, assessment and offers remain future work.

## Phase 1 and 2 audit

Reviewed the combined change from the parent of #192 through #193. The current workflow keeps closed jobs terminal. Reopening means resuming a paused listing after checking the deadline. To extend an expired publication, pause it and edit its deadline. The application form and capacity stay locked after first publication. Any prior published job without the new version marker retains its original declaration requirements.

| Area | Evidence and boundaries |
| --- | --- |
| Studio | Desktop and mobile browser regression, server draft recovery after clearing session storage, manual Liberian workplace entry, two vacancies, CEFR, custom declarations and CV publication. The live publisher journey also switches to tablet size. |
| Discovery | Each structured filter and combined query tested through PostgreSQL. Currency and period must accompany numeric bounds. Three sort orders cover 23 distinct results over two pages. Saved-job ownership, alert opt-in, deduplication, pause, republication, expiry and suspended organization checks use synthetic accounts. |
| Applications | Mandatory negative answers block final submission while a draft remains editable. Uncertain declarations proceed to human verification. No automatic credential inference. Profile preview, submission consent, upload, download, changed versions, competing applications, withdrawal and receipts are covered. Drafts and rejected applications cannot be withdrawn. |
| Recruitment | Admin, manager, recruiter, screening reviewer, inactive interviewer and offer approver grants are checked through service or policy tests. Vacancy assignment, revocation, private notes, shortlist, on hold, selection capacity and applicant messages are covered. Private notes stay out of candidate history. |
| Reliability | Eager double writes are guarded by row locks and version checks. Search filters and drafts remain scoped to their owner. Equivalent reordered JSON from PostgreSQL no longer prompts the user to overwrite the local draft. |
| Deferred | Interview and offer transitions remain disabled. Hosting, full keyboard and screen reader certification, real device coverage, production latency budgets and provider failures require separate validation. |

### Local performance sample

The baseline was f5266c6. These numbers measure service calls against isolated PostgreSQL on the same development host, with ordinary background load. For catalog tests, generate 5,000 open jobs under one approved organization with repeated survey descriptions, 10% Research and 20% Bong County. Fetch 20 results, discard two warm-ups and report the median of seven calls. The new query avoids matching for empty filters and exposes structured filters to the PostgreSQL planner via a lateral table function. The publication transaction uses the same predicate. The keyword scope now includes additional workplaces, categories and eligible countries.

| Exercise | Before (ms) | After (ms) |
| --- | ---: | ---: |
| Jobs, no filters | 165 | 24 |
| Research, Liberia, Bong | 161 | 62 |
| Surveys, high school, deadline order | 185 | 96 |
| Publish with 1,000 searches, 200 alerts | 76 | 46 |
| Recruitment counts and first filtered page, 1,000 submitted applications | 59 | 65 |

Publication and applicant measurements are medians of seven calls including the first. The board query was unchanged and varied widely between runs. No speedup is claimed for it. The benchmark is a small sample. Recheck with representative tenants, network latency and concurrent writers before setting a service objective. Synchronous matching remains sensitive to subscription volume. Substring and nested JSON matching can still scan rows. Test exact filter combinations before adding write-heavy indexes.

### Release checks

- Run the commands above only against an isolated database. On a clean database expect 86 migrations at this revision. The final migration creates a function and replaces a wrapper. Earlier app builds can still call the previous signature.
- The live harness uses preauthenticated sessions, a deterministic clock and isolated files. A separate local exercise used the application's S3 adapter against a disk-backed emulator and a synthetic PDF. Hosted bucket policies and external map services were not exercised.
- Keep production approval separate from PR review. Before production, validate object storage, sign-in, end-user network conditions, accessible navigation and high-volume notification throughput in staging. No production schema change is required to review this PR.

### Additional browser acceptance

A combined synthetic session exercised alert creation before publication, job discovery, bookmarking, private draft recovery in another browser session, document upload and download, team assignment, recruiter notes, shortlisting, applicant history and withdrawal. The applicant could not see the private note. With the browser offline, the publisher retained their edits and saw the failed-save warning. Editing again after reconnection saved the buffer. The warning now appears in the studio form even when the mobile footer hint is hidden. Desktop and mobile regression tests assert that the confirmation is visible and the title was actually saved.

A keyboard check opened the filters using Enter and reached the category field using Tab. One saved-search click to visible result took 1.77 seconds with Chromium simulating 300 ms latency, 64,000 bytes/s download and 32,000 bytes/s upload. This was a warm development page, not a production load-time target.
