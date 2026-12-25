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

Apply 20261225080000_scholarship_awards with Prisma migrate deploy and regenerate the client before serving the new backend. The nullable columns preserve historical applications. Verify dashboard counts, one invitation and offer response with isolated staging accounts before rollout. If reverting, pause award mutations and reconcile active offers before restoring older writers. Preserve the migration and recorded responses.
