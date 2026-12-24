# Scholarship Completion Phase 1

This extends the existing seven-step scholarship studio and opportunity application workflow; it does not redesign the studio or activate Virtual Campus.

## Applicant workflow

- Required and preferred declarations are derived from published scholarship terms. Unknown is allowed, explicit failure of a required criterion blocks submission; preferred criteria never block it.
- Declarations persist in drafts and are snapshotted with the terms at submission. No citizenship, age, gender or financial condition is inferred from profile fields. An authorized reviewer verifies documentary evidence. Older submissions without declarations remain reviewable and are labeled not recorded.
- Existing required application questions, private uploads, profile consent, opening/deadline, application limit and optimistic version checks are enforced on the server.
- Applicant status events and applicant-facing messages are provided through existing notification and application history mechanisms. Reviewer notes, assignments, and rankings are not exposed to applicants.

## Organization workflow and policy

- Primary administrators assign eligible organization members with application-review permission. Single reviewer and scoring-rubric methods require one assigned reviewer; committee requires 2–10.
- Staff can see only assigned scholarship applications and files; existing general opportunity review scope remains intact. Assignments notify reviewers without exposing applicant PII. Self-review and foreign-tenant assignment are forbidden.
- Each assigned reviewer records findings for all eligibility criteria, an assessment and recommendation, and private evidence notes. Scoring-rubric assessments use exactly the published criteria and weights; other methods use a 0–100 overall score. All active assessments must be complete, all required findings confirmed, and a strict majority recommend selection for positive decisions. Reviewers cannot see peers' assessments; the primary administrator can inspect all assessments. The administrator may reject a completed assessment with a visible explanation, even if it was recommended.
- The dashboard shows counts and current rankings (qualified applicants only), sorted by mean assessment score, submission time and ID. Rankings advise decisions; they do not automatically select or reject anyone. Previously selected or shortlisted applicants may lose ranking if a reviewer loses access; previous decisions are not silently changed.
- Selection changes status atomically, checks any published award count against active selected applications under the existing organization/opportunity lock, and records applicant-facing events and staff audit. A withdrawal releases an active award slot. If no award count was specified, there is no numeric cap.
- Revoked reviewer membership is excluded immediately, and incomplete or unavailable assignments prevent new decisions until replaced. Reassigning a previously removed reviewer clears their current assessment; assessment revisions are retained separately. The administrator can return a shortlisted application to review.
- Interview and other stage metadata remain visible in the published scholarship; this phase does not implement interview scheduling, award disbursements, external referee portals, or automatic eligibility verification.

## Deployment

Apply the two additive Prisma migrations and regenerate the client before starting the updated application. The database constraint rejects cross-tenant, self and non-scholarship assignments. Existing opportunity data and scholarship editor drafts are preserved. No live migration or deployment is performed as part of the pull request.
