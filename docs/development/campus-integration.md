# Campus integration and handover

[Owner decisions D01–D15](virtual-campus/OWNER_DECISIONS.md) approved 2026-12-28. Earlier pending labels are historical. Apply phased limits and verify institutional and release gates separately. No merge or deployment without explicit owner approval.

Agent 1 (round 2) now owns both Campus workstreams and integration. See [current lock](virtual-campus/AGENT_LOCK.md). Read [current scope](../governance/MVP_SCOPE_FREEZE.md). Entries below are historical.

## Integration checkpoint, 28 December 2026

Owner-authorized #213 merged as 1cfd5d919ea266fb37a0f43d4b46a7d13522dafa. Its tree matches 85339107b9846c1b6c9dee8986f69181589ac8ce. Seven PR jobs passed. Preserve partial Challenges criteria 49 and 53. See the [Opportunities audit](../opportunities-status.md).

#245 b01f1aab043bfb7b17322b947bc264a2f3296077 contains #240 through #244 and the earlier classroom work. This integration candidate joins both histories without changing the source branches. Review one consolidated diff against main and avoid separately landing duplicate histories. Keep Campus preview restrictions and all migrations. The shared Prisma conflict was resolved using the same combined schema construction as the #213 populated rehearsal.

P0 privacy correction in My Campus. On returning to the tab, clear old personal reports, abort stale reads and refetch authorized relationships. Two regressions failed before the fix and 21 focused tests passed afterward. A focus change during a relationship decision leaves its existing lock in place. Focus refresh does not provide continuous revocation while the tab remains active.

## Next action and remaining scope

Check the draft PR for the current commit and all workflow results, including populated migration and classroom archive comparisons. Reconcile any failing assertion first. Coordinate #243 learner navigation review with the Campus owners. Verify existing institution onboarding, admissions, guardian and sponsor, grading, finance and classroom journeys against [the Campus tracker](../virtual-campus-mvp-status.md). Confirm learner assignment submission and feedback, school fee invoicing and authorized sponsor statements separately from teaching assignments and platform registration charges. These P1 items require evidence and owner coordination before closure. Degree Phase 4 remains gated by foundation acceptance. P2 manual device, accessibility and low bandwidth checks remain open. VR and AI extensions remain outside this integration.

No authorization to merge Campus, activate payments or enable production. Hosted delivery, MFA, storage, recovery, physical devices, screen readers, institution UAT and staging are deferred. No release certification.

## Notification return and combined regression

AGENT 3, draft #246, integration/agent3-campus-245. Parent 5f2ee70ec7ce246d2928600ef0461a99c79372a9. Combined schema migrated from empty through 110 migrations, isolated PostgreSQL 19 passed 97/97 including Opportunities, Campus, Grade School, TVET, billing, notifications, messaging and private search. P1 sign-in return lost all three Campus notification destinations. Reproduced three failures and preserved only the recognized preview queries. Production continues to discard these parameters. No authorization or API changes. All 32 focused tests passed. Verify all seven workflows on the resulting SHA recorded in #246 before considering integration. Outstanding work and ownership remain as above.
