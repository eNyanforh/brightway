# Isolated recovery and hosted gates · #246

No deployment authority. Use only approved synthetic environments. Source and recovery must be independently verified and different. Stop on any production identifier, missing inventory, shared credentials, unexplained difference, access change or policy uncertainty. No destructive migration rollback.

## Repeatable CI evidence

On a draft PR targeting main inspect Campus combined acceptance and Jobs browser acceptance at 1280 px. Use the pinned workflow environments. The Campus job copies tests/campus/campus-live.mjs to frontend/e2e/campus-live.spec.mjs and runs `npm run test:browser --workspace frontend -- campus-live.spec.mjs` against disposable PostgreSQL 16. The Jobs job runs `cd backend && node --test test/opportunities.database.test.js` with the workflow's synthetic fixture flags and container ID. A local test without those flags cannot certify object restore.

Campus preview and packaging are distinct gates. The normal private package requires NODE_ENV=production, which disables Campus API rollout and hides the frontend routes. Do not relax this control. Obtain owner approval for an isolated development/test preview with synthetic identities, HTTPS and access restrictions. Only in that environment set VIRTUAL_CAMPUS_PREVIEW_ENABLED=true and VIRTUAL_CAMPUS_PREVIEW_ORGANIZATION_IDS to the comma-separated approved organization UUIDs. Verify outsider and non-allowlisted entry denial. Use a separate private R2_CAMPUS_BUCKET, CAMPUS_PRIVATE_STORAGE=true, CAMPUS_SCAN_ATTACHMENTS=true, approved CAMPUS_QUOTA_BYTES and maintained /usr/bin/clamscan with current definitions. Keep private media disabled unless separately approved and verified. Exercise the scanner failure path and deny retrieval to unrelated accounts.

Campus compares ordered academic and ledger rows, mandatory event types, all migration files against restored checksums and public-table fingerprints. A previous source checkout with matching lock and schema reads receipts and rechecks revoked sponsor access against the restored database. This is a limited service compatibility check. The browser job also captures processed private classroom uploads under a temporary directory outside the checkout. After the database comparison, campus-object-restore.mjs verifies the complete fixture inventory and hashes, authorized reads, denied access before storage and truncated object rejection. Successful reads append audit rows only to the restored clone. Jobs captures fixture bytes before the dump, restores PostgreSQL to a different database and checks the restored Challenge metadata, digest, actual content, authorized history, denial, absence and corruption. These are separate fixture populations. They cannot certify one coordinated multi-bucket application recovery.

## Hosted exercise after separate authorization

1. Follow [private staging](../../../PRIVATE-STAGING.md) and [Challenges target controls](../challenges-phase-2/STAGING.md). Use ignored host secrets and verified TLS. Confirm isolated runtime/direct DB, empty recovery DB, private photo, identity, message, post and application buckets and separate backup/recovery credentials per approved inventory. Include any additional configured material stores. No public URLs. Use `node backend/scripts/check-staging-env.js` and `node backend/scripts/check-challenges-staging.js --health` on the approved runner only. Retain exit status, never values.
2. Verify liveness and /api/v1/health/database separately. Deliver a code to a synthetic mailbox, reject replay and expiration, test personal and management MFA separately and verify a private reminder reaches only intended recipients through sign-in. Verify scanner quarantine, refusal on timeout, clean authorized download, outsider denial and redacted error alerts. A configured scanner, alert destination and provider evidence are still required. Verify cleanup heartbeat and operator notification.
3. Stop writers, scheduled tasks and cleanup. Capture revision, UTC cutoff, provider version IDs and a restricted manifest for every object with logical store, key, version, length, MIME, SHA-256, owner, reference and retention state. Take a consistent export and copy the referenced versions to independent encrypted storage before resuming writes. Include tombstones and pending uploads. Maintain approved recovery point/time targets.
4. On the isolated runner use preconfigured private PostgreSQL service profiles with no secrets in commands. Confirm targets with the operator before running. Recovery database must be new, empty and access-restricted. The following compares every public table using the CI query on a small synthetic dataset. Keep source frozen through comparison.

```bash
set -euo pipefail
umask 077
: "${SOURCE_SERVICE:?}" "${RESTORE_SERVICE:?}"
test "$SOURCE_SERVICE" != "$RESTORE_SERVICE"
test "$(PGSERVICE="$RESTORE_SERVICE" psql -XAt -v ON_ERROR_STOP=1 -c "select count(*) from pg_tables where schemaname='public'")" = 0
PGSERVICE="$SOURCE_SERVICE" pg_dump -Fc -f snapshot.dump
pg_restore --list snapshot.dump >/dev/null
PGSERVICE="$RESTORE_SERVICE" pg_restore --exit-on-error --single-transaction --no-owner -d "service=$RESTORE_SERVICE" snapshot.dump
for side in SOURCE_SERVICE RESTORE_SERVICE; do
  PGSERVICE="${!side}" psql -XAt -v ON_ERROR_STOP=1 > "$side.rows" <<'SQL'
SELECT format('SELECT %L, count(*), encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text, chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"), ''''), ''UTF8'')), ''hex'') FROM %I.%I AS t', tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename COLLATE "C"
\gexec
SQL
  test -s "$side.rows"
done
cmp SOURCE_SERVICE.rows RESTORE_SERVICE.rows
```

5. Reapply reviewed restricted ownership and grants. Restore files to separate empty private stores. Match every manifest entry to the restored database and every live reference back to bytes. Compare actual downloaded hashes, sizes and metadata. Reconcile unreferenced or pending objects against the frozen inventory, quarantine mismatches and never silently delete. Verify no publicly accessible files, authorized read and peer, revoked and cross-tenant denial. Use provider-specific restore commands only after provider selection and scope review.
6. Reconcile latest result revisions, original submissions, receipt IDs, unique payment references, allocations, credits, reversals, cancellations and consent withdrawal against the source audit, independently per currency. Use the F and P cases in [role cards](ROLE_CASES.md). Verify prior compatible images in isolation with outbound traffic suppressed and read-only access first. Retain forward schema and all history. If incompatible stop and return to the reviewed image. Do not reopen traffic based on database success alone.
7. Record source and restored SHA, cutoff, duration, row and object counts, hashes matched, discrepancies, access outcomes, reviewer, incident and recovery decision privately. Compare with owner targets. Keep affected scope closed pending reconciliation and signed operator and institutional review.
