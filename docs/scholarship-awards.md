# Scholarship interviews and awards

## Operating the workflow

Open Organization workspace → Applications → Scholarship selection dashboard. Pick a scholarship and open an applicant. Only the primary administrator can run interviews or issue and confirm offers. Existing review and self-review restrictions apply.

1. Shortlist a qualified applicant. An interview is optional. Enter a local start time and venue or meeting link. BrightWay sends an in-app invitation and stores the instant in UTC. Rescheduling and cancellation send new notices. The current application is authoritative.
2. Once the interview begins the administrator can record one final integer score from 0 through 100 with private notes. A pending interview must be scored or cancelled before a decision. The interview score appears beside the assessment score. Ranking remains based on Phase 1 evidence. There is no automatic weighting.
3. Add a shortlisted applicant to the waitlist or select directly. Filter by waitlist to compare candidates. Promote by choosing Selected and entering the message to include in the letter. Promotion is manual. Selection rechecks current reviewers and available slots under the opportunity lock.
4. Selection reserves a slot and issues a downloadable text letter using the submitted terms. For pre-migration selected records, choose Issue offer letter. No historical decisions are changed automatically.
5. The applicant opens My applications, reads the letter and confirms a single response. A decline marks the application NOT_SELECTED and releases its slot. Acceptance retains the slot. The administrator receives a notification and can confirm an accepted award. Existing withdrawal behavior releases a reserved slot, including after confirmation.
6. Refresh the dashboard to see current stage counts. Pending, accepted and confirmed counts are mutually exclusive. The interview mean includes all recorded scores, including later withdrawals. Invitation count reflects retained schedules, excluding cancellations. Stage filters rank within the filtered group.

## API and integrity

- POST /api/v1/organization-workspace/:organizationId/applications/:applicationId/award accepts expectedVersion and action. INVITE needs startsAt (UTC ISO) and location. SCORE needs score and notes. CANCEL_INTERVIEW, WAITLIST, ISSUE and CONFIRM require no extra fields.
- POST /api/v1/applications/me/:applicationId/offer accepts expectedVersion and response (ACCEPTED or DECLINED).
- The existing status endpoint issues the first letter. The existing selection endpoint accepts optional stage. Stale writes return 409. Reload before deciding again.
- Award mutations and audit entries commit together. Private interview notes are returned only in the primary administrator detail response. Invitations and response notices use platform notifications. Selection uses the existing application event feed.
- No external email, calendar integration, payment processing or automated offer expiry is included.

## Release

Apply 20261225080000_scholarship_awards and 20261225090000_scholarship_history with Prisma migrate deploy and regenerate the client before serving the new backend. The nullable columns preserve historical applications. Verify dashboard counts, one invitation and offer response with isolated staging accounts before rollout. If reverting, pause award mutations and reconcile active offers before restoring older writers. Preserve the migration and recorded responses.

## History and operational checks

Public interview and offer actions appear in the existing application timeline. They have separate platform notices where appropriate. History-only rows start with dismissedAt populated to suppress duplicate status notices. Private interview notes and scores never enter the public timeline. The decline total includes a decline followed by withdrawal. Filtering by Declined lists only current declines. Historical withdrawals that predate award history cannot be reconstructed from the current stage alone.

The history migration checks new offer and score writes immediately. Its two NOT VALID constraints avoid a table scan on release. Schedule validation of legacy rows in a maintenance window after reviewing existing offers and scores.

```sql
ALTER TABLE "OpportunityApplication" VALIDATE CONSTRAINT "scholarship_offer_required";
ALTER TABLE "OpportunityApplication" VALIDATE CONSTRAINT "scholarship_score_valid";
```

## Live regression

From the workspace root, install locked dependencies and Playwright Chromium. Use disposable PostgreSQL credentials for TEST_DATABASE_URL and configure separate application destinations per the database test guard. Run:

```sh
npx --no-install playwright install chromium
SCHOLARSHIP_LIVE=1 npm run test:database --workspace backend -- --migrate
```

Set CHROMIUM_PATH only when using a locally installed browser. The optional test binds to loopback on an ephemeral port. It mounts the React application and organization review screens behind seeded sessions with the real opportunity router, session authentication, services, Prisma and PostgreSQL. It uses fixture accounts, a controlled clock and in-memory evidence storage. It does not intercept browser API requests. It bypasses interactive sign-in, the outer navigation shell, production document processing and external object storage. Do not point these tests at production.

The live run publishes a separate fixed-amount scholarship through the seven-step wizard and verifies its stored value and required uploads. The committee scenario uses a service-created scholarship. The separate Opportunities Playwright suite exercises the creation wizard with fixture responses. Before release, smoke-test login, creation, upload, download and notification navigation with the configured staging storage and authentication providers.
