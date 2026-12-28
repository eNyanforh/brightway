# Student invitations

Review alongside #202 before integration. Add an invitation record linked to one configured engine and two existing accounts. Keep staff invitations separate. No staff, roster, grades, billing or admission mutation follows a student response. Academic managers still validate and register students separately. Retain history and expire after seven days. A pending invitation is unique per institution, engine and recipient.

Proposed API under /organization-workspace/:organizationId/campus/student-invitations uses the existing allowlist, authenticated session and write protections. POST creates, GET with engine lists recent invitations for managers, GET /mine returns personal pending invitations, POST /:id/respond accepts or declines, POST /:id/revoke cancels. A notification points to Learning with the institution ID. The client must not infer record access from acceptance.

Run in the same isolated PostgreSQL environment as #202. This additive table contains private identifiers. Before rollout test backups, restore to a separate database, compare old records and verify replays. Revert by disabling preview and preserving invitation history. No automatic drops.

The isolated campus-postgres workflow runs the existing database test command against disposable PostgreSQL on PRs targeting the foundation branch. Remove that branch-specific workflow before final integration. The main workflow already runs these tests on PRs targeting main.
