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

Review pending migrations before deploy. The first status may exit nonzero for pending migrations. Resolve divergence or failed migrations first. Keep dumps outside source control. Apply 20261225100000_jobs_pipeline before 20261225150000_job_discovery. The latter adds nullable application fields, draft, search and publication tables, the matching function and indexes. Schedule the index builds and publication backfill during a quiet window. Apply the schema before starting updated services. Check legacy assignment access as described in jobs-phase-1.md.

For a local rollback, stop writers, preserve the current database, create a separate empty database and restore with `pg_restore --exit-on-error --no-owner --dbname="${LOCAL_RESTORE_URL:?empty local database required}" before-jobs.dump`. Check row counts and snapshots before switching both local URLs and regenerating the client from the previous revision. Reconcile post-backup writes separately. Do not reset shared databases.

## Validation

Run npm test, npm test -w frontend, npm run lint -w frontend, npm run build and npm audit from the root. On a migrated disposable PostgreSQL database with TEST_DATABASE_URL set, run from backend with Chromium installed:

```sh
JOBS_LIVE=1 SCHOLARSHIP_LIVE=1 node --test --test-concurrency=1 test/*.database.test.js
```

Set CHROMIUM_PATH for a custom executable. The live harness uses actual React pages, session cookies, Express and PostgreSQL with synthetic identities and an isolated in-memory file adapter. It does not certify a hosted object store, map provider, or production delivery. Browser regression fixtures run separately with npm run test:browser -w frontend. Interview scheduling, assessment and offers remain future work.
