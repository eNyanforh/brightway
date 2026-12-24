# Scholarship Completion Phase 2

Phase 2 extends PR #189 without redesigning the approved seven-step studio or changing the Virtual Campus launch scope.

## Interviews

Primary administrators schedule an interview using an exact time, timezone-converted client input, duration, mode and joining instructions. Applicants can confirm, decline or request a different time. Rescheduling retains the prior appointment as cancelled; only one active interview can exist for an application. A confirmed interview can be marked completed or no-show only after its scheduled end. The organization records internal notes and a separate applicant-facing outcome. If the published selection stages include Interview, the service requires a completed interview and no active appointment before final selection. Cancellation and outcome records remain visible in history.

## Independent references

The primary administrator may request a nomination from the applicant. The applicant chooses a specific independent BrightWay member by exact username and consents to limited disclosure (name, scholarship title and organization). The invitation is delivered through a platform notification to the authenticated reference-request portal. Only the nominated active, email-verified member can respond, within 14 days, and the submission requires explicit consent. There is no anonymous token or unauthenticated link, email invitation, raw contact disclosure or upload. Existing recommendation-letter upload requirements remain unchanged; an independent digital reference supplements them and is not a new retroactive publication requirement.

Each application permits at most five distinct reference requests, three pending at a time, and an applicant may create at most fifteen within a rolling day. Nomination reminders are limited to one per day and three total. Self-reference, blocked accounts and reviewing organization members are ineligible; independent referees cannot also be assigned as reviewers. Pending requests may be revoked and are revoked when review ends. The applicant sees statuses only, not the confidential statement; authorized assigned reviewers and non-conflicted primary administrators see the submitted evidence. Completed statements are immutable. A referee sees only their own request and response, not the underlying application or files.

## Offers and allocation

Selecting a scholarship applicant atomically creates a response-pending award with a 14-day deadline and the snapshotted fixed monetary terms, if any. Historical selected applications are backfilled as allocated offers without a retroactive response deadline. Accepting or declining is explicit. An overdue offer cannot be accepted; a primary administrator must explicitly expire it to release the allocation. This avoids an unreviewed automated expiry or accidental loss of historical awards.

Selected applications retain their decision history even when offers are declined, expired or cancelled. Only offered, accepted and completed awards count toward allocation; withdrawal of an unfulfilled award also releases the slot. Previously declined/expired/cancelled recipients do not enter active ranking. Administrators can select another already eligible applicant; there is no automatic promotion or award reallocation.

## External fulfillment

Primary administrators can record cash fulfillment against a fixed monetary award after acceptance, using the published currency and exact cents. The total cannot exceed the award amount, and completion requires the entire fixed amount. For an award without a fixed cash value, administrators may record in-kind or institution-provided support; at least one active fulfillment record is required before completion. Other funding structures do not imply a cash value. The applicant sees amounts, recorded dates and applicant-facing descriptions; external reference IDs and correction reasons are admin-only.

This is **recordkeeping only**: BrightWay does not move money, collect bank details, integrate with a payment provider, issue receipts on behalf of a bank, or claim external payments were independently verified. The administrator attests that fulfillment occurred externally. Records are append-only through the service except a one-way reasoned void before completion; old references cannot be reused. An award with active fulfillment cannot be cancelled or withdrawn. Completed awards cannot be edited through this workflow. A separate SQL trigger checks monetary limits, matching currency, accepted status and one-way corrections. No automated renewal, refund, dispute settlement or tax computation is implemented; the published renewal terms remain visible.

## Security and deployment

All applicant and referee actions use authenticated personal sessions and optimistic versions. Admin commands inherit the existing organization, current staff permission, MFA and primary-admin gates. Transactions use the organization/opportunity locks, and applicant/referee response events, staff audit, notifications and lifecycle mutations commit together. Financial details are visible only to the applicant and non-conflicted primary administrator. No new public endpoint reveals an application or confidential statement.

Apply both additive Prisma migrations and regenerate the Prisma client before deploying. The migrations preserve the approved studio and existing application history; no production database has been changed in this pull request.
