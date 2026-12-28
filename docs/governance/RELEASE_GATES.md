# Release gates · NOT READY

[Owner decisions D01–D15](../development/virtual-campus/OWNER_DECISIONS.md) approved 28 December 2026. Collect institution-specific policies and signed evidence below. Staging recovery targets are at most 24 hours of loss and 4 hours to restore. Design approval permits no spending, infrastructure changes or deployment.

Require all seven workflows for the same candidate, zero unresolved critical defects, original §32 acceptance, full integration evidence, signed supervised results, verified hosted operations and separate owner authorization. A green package does not authorize a deployment.

## Consolidated owner inputs

1. Confirm pilot organizations for each engine and named institutional, security and support witnesses. Supply approved policies for minors, retention, placement, grading, fees and corrections. Use [19 role cases](../development/virtual-campus/ROLE_CASES.md) with synthetic people, separate accounts, scoped grants and outsider controls.
2. Approve isolated host, private access network, DNS, trusted TLS, restricted runtime and direct DB roles, separate empty recovery database, independent encrypted backups and recovery objectives. Use [configuration](../../PRIVATE-STAGING.md) and deploy/staging/.env.example. Never place credentials in Git or PR comments.
3. Supply staging-only sender and recipient allowlist, email secrets, separate personal and management MFA keys, private per-purpose storage and independent backup/recovery access through the host secret manager. Verify scanning, cleanup heartbeat, health, readiness, error redaction and alert delivery with an on-call owner.
4. Approve separate synthetic preview for Campus. Production-mode bundles disable it. Follow [restore and preview runbook](../development/virtual-campus/RECOVERY.md) and [Challenge preflight](../development/challenges-phase-2/STAGING.md). Preserve production closure. Reconcile the full database and actual object inventory before any hosted rollback exercise.
5. Provide physical phones, tablets and keyboard/screen-reader operators, representative network profiles and performance acceptance targets. Record browser, device, timings, delayed responses, retries, authorization changes and accessibility outcomes.
6. Execute cross-product identity, organization, messaging, publishing, admissions, Opportunities, Campus, billing and moderation journeys. Separate real provider delivery and MFA from synthetic checks. Keep Challenges 49 and 53 open until hosted proof. Require signed results and owner approval for each promotion.
