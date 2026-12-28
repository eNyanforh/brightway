# BrightWay engineering

[Owner decisions D01–D15](docs/development/virtual-campus/OWNER_DECISIONS.md) approved 2026-12-28. Earlier pending labels are historical. Apply phased limits and verify institutional and release gates separately. No merge or deployment without explicit owner approval.

Read [scope and primary sources](docs/governance/MVP_SCOPE_FREEZE.md), [requirements](docs/governance/MVP_REQUIREMENTS.md), [decisions](docs/governance/ARCHITECTURE_DECISIONS.md), [release gates](docs/governance/RELEASE_GATES.md) and [current handover](docs/development/virtual-campus/HANDOVER.md) before work. Respect the sole developer lock. Verify the remote parent and open PR. Preserve history, migrations, tests, permissions and approved behavior. Never replay prior recovery patches. Record IDs, changed paths, exact tested revision, commands, results, skips, blockers and next action. Distinguish synthetic from witnessed evidence.

Freeze applies across products. Record proposed changes in docs/governance/CHANGE_REQUESTS.md. Require explicit owner approval for new features, rule changes, merging, provisioning or deployment. No production data, live payment activation, secrets or forced ref updates. Use isolated synthetic tests. Fail closed on private reads and do not bypass Campus foundation gates.
