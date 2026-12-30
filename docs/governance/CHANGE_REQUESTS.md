# Change requests

**A08 · approved by project owner 30 December 2026 · Jobs contact.** Master §§13, 15–16, 28.2. Extend S06.03, S06.05–06 and clarify S08.01. Previously an employer could review an application but had no dedicated way to contact the applicant. Add consented contact fields and a vacancy-specific thread with notifications, stopping and block checks. Two additive tables, no new service or spending. Preserve historical submissions and require new consent. See [A08](ARCHITECTURE_DECISIONS.md) for rollback, [owner tests](../../OWNER-ACCEPTANCE.md) and [PR 246](https://github.com/eNyanforh/brightway/pull/246) for the effective SHA and evidence.

**A07 · approved by project owner 30 December 2026 · Jobs only.** Master §§13, 16, 28.2 and S06.01, S06.03–06. Replace employer recruitment processing with vacancy publication, internal application and private review. No additional infrastructure, migrations or new grants. Preserve legacy data. Test receipt, duplicate denial, withdrawal, closing, applicant isolation, staff access, disabled routes and retained categories. See [architecture](ARCHITECTURE_DECISIONS.md) and [PR 246](https://github.com/eNyanforh/brightway/pull/246) for the implementation SHA, results and recovery point.

No expansion approved by the freeze directive. Before a scope change record requester, date, affected requirement and master section, current behavior, proposed behavior, privacy and migration effects, cost, test and rollback plan, owner disposition and effective SHA. Add approved exceptions to ARCHITECTURE_DECISIONS.md and update the matrix. Defer other proposals.

| Request | Disposition |
|---|---|
| D01 | Approved B on 2026-12-28. Original sources received and authority ratified. |
| D02–06 | Approved B, C, C, C, A then B. Retain published totals, manual decisions and written work. Later automation and Phase 4 remain gated. |
| D07–12 | Approved C, B, B, B, C, B. Synthetic fixtures only until specific policies and witnesses are confirmed. |
| D13–15 | Approved B, C, B. Private staging and preview design only. Explicit registrar delegation, no blanket permissions. |

See [A06 and the binding implementation boundaries](ARCHITECTURE_DECISIONS.md). No new product scope or release authorization.
