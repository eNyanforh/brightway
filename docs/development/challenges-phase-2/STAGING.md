# Challenges Phase 2 — private VPS release gate

AGENT 2. No production, no merge, no purchase. Prior green candidate 8a78c9159bfe988014153950ed5608290b1ae582; new opt-in preflight and tests require fresh CI. See [register](../../challenges-phase-2.md#acceptance-register) and [prior detailed readiness report](https://github.com/eNyanforh/brightway/pull/213#issuecomment-8149165662).

## Provisioning (owner)
Starting estimate: Ubuntu 24.04 LTS, 4 vCPU, 8 GB RAM, 80 GB SSD, Docker Engine and Compose v2, Git, PostgreSQL client tools. Not a measured minimum. Budget planning only: VPS USD 20–50/month, Neon 0–30, R2 0–10 for small synthetic inventory, Resend 0–20, domain amortization 1–3; total 21–113/month excluding taxes, backups beyond allowance and usage spikes. Not live quotes. Optional managed monitoring and offsite encrypted backup. Use separate cloud projects/accounts where feasible, MFA on cloud consoles, least-privilege roles. No laptop dependency.

Allow SSH only from trusted IP/VPN; no public PostgreSQL, Docker daemon or API ports. Existing compose binds 127.0.0.1:8443. Use approved VPN/private reverse proxy or SSH tunnel; DNS and trusted TLS certificate must match CLIENT_URL. Do not expose the staging app publicly. Firewall changes require retaining an active authorized SSH session.

Neon: create a separate staging project/database and a separate empty recovery project/database, never a branch containing production data. Use pooled runtime and direct migration URLs, same staging database, sslmode=verify-full. Restrict roles and network access. R2: private photos, identity, application, backup and empty recovery buckets; separate post/message buckets if used. Disable public access and custom public domains; restrict tokens to intended buckets. Resend: verified staging sender domain (provider DNS records), synthetic test recipients only; use restricted sending key, inspect delivery/bounce events. MFA: generate distinct keys using openssl rand -hex 32, preserve keys securely for recovery; use synthetic admin/reviewer/participant identities and separate recovery codes.

## Existing deployment
Reuse deploy/staging/compose.yaml, root Dockerfile, deploy/staging/nginx.conf and deploy/staging/.env.example and generic check-staging-env.js. Copy template with umask 077 to deploy/staging/.env.staging on VPS; never commit. Add R2_APPLICATION_BUCKET to runtime env; see prior report for full generic variable list. Keep backup/recovery secrets in a separate protected operator env file, not runtime containers. For opt-in preflight provide generic env plus:
```
CHALLENGES_STAGING_ACK=synthetic-only-approved-targets
CHALLENGES_STAGING_DIRECT_TARGET=
CHALLENGES_STAGING_RUNTIME_TARGET=
CHALLENGES_RECOVERY_DATABASE_URL=
CHALLENGES_RECOVERY_DATABASE_TARGET=
CHALLENGES_STAGING_R2_ACCOUNT_ID=
CHALLENGES_STAGING_APPLICATION_BUCKET=
CHALLENGES_STAGING_ORIGIN=
CHALLENGES_BACKUP_BUCKET=
CHALLENGES_RECOVERY_BUCKET=
CHALLENGES_APPROVED_BACKUP_BUCKET=
CHALLENGES_APPROVED_RECOVERY_BUCKET=
CHALLENGES_BACKUP_ACCESS_KEY_ID=
CHALLENGES_BACKUP_SECRET_ACCESS_KEY=
CHALLENGES_RECOVERY_ACCESS_KEY_ID=
CHALLENGES_RECOVERY_SECRET_ACCESS_KEY=
```
Targets are independently owner-approved host:port/database identities, exact bucket names, account ID and HTTPS origin. Never derive approvals automatically from supplied credentials. Name checks and allowlists cannot prove that a mislabeled resource is nonproduction; owner must independently confirm cloud resource IDs, access policies and synthetic-only data before any connection. Recovery DB and bucket must be empty for initial preflight.

From reviewed repository root, after owner approval and secure env setup:
```sh
export BRIGHTWAY_REVISION=$(git rev-parse HEAD)
# Set STAGING_TLS_CERT and STAGING_TLS_KEY to approved private host paths.
docker compose -f deploy/staging/compose.yaml build api web
docker compose -f deploy/staging/compose.yaml run --rm --no-deps api node backend/scripts/check-staging-env.js
docker compose -f deploy/staging/compose.yaml run --rm --no-deps -w /app/backend api npx --no-install prisma migrate status
# After backup and review, run migrate deploy using the same prefix.
docker compose -f deploy/staging/compose.yaml run --rm --no-deps -w /app/backend api npx --no-install prisma migrate deploy
docker compose -f deploy/staging/compose.yaml up -d --wait --wait-timeout 90 api web cleanup
docker compose -f deploy/staging/compose.yaml ps
```
Run opt-in preflight in trusted operator environment at repository root with dependencies installed (npm ci), generic and separate operator variables securely injected, then node backend/scripts/check-challenges-staging.js --health. Before migration, migration status may fail for pending migrations; do not treat that as authorization to migrate. Run again after migration. Mock tests: node --test backend/test/challenges-staging.test.js. Preflight probes read-only DB connectivity, migration status, bucket reachability, empty recovery targets and optional HTTPS health. Use simple ASCII database names (letters, digits, underscore, hyphen), canonical DNS names without a trailing dot, exactly one sslmode=verify-full parameter, no other URL parameters, and no TLS-disable environment overrides. Recovery emptiness checks user relations (including views and sequences), not every possible database object. The API health response must identify BrightWay and healthy status. The owner must verify the approved recovery database is newly created, including roles, functions and extensions. It does not verify email delivery, MFA behavior, public bucket policy, write permission or actual recovery; these require hosted acceptance. Compose ps checks container availability separately. Do not bypass TLS. Monitor health, queue age, failed notifications and cleanup, DB/storage usage, sanitized rotating logs. Existing restart policy unless-stopped; measure CPU/RAM before setting limits. Stop with docker compose -f deploy/staging/compose.yaml stop api web cleanup; do not remove volumes.

## Backup and restore
Quiesce all writers including API workers; verify no external writers. Use protected libpq service config targeting only staging. With PGSERVICE set to the independently approved staging service and PGSERVICEFILE/PGPASSFILE protected (0600), run pg_dump -Fc -f staging.dump and pg_restore --list staging.dump. Inventory application objects with key, byte length and SHA256; copy to private backup using scoped credentials, encrypt backup and manifest. Compare DB references including immutable historical snapshots and pending upload reservations. Quarantine suspect orphans, never blind delete. Restore into independent empty recovery DB with PGSERVICE set to the independently approved recovery service and pg_restore --exit-on-error --no-owner --no-privileges -d 'service=brightway-recovery' staging.dump (use the actual approved service name); copy bytes to recovery bucket, compare hashes and missing/extra keys, verify migrations and historical access/denials. Corrupt only disposable recovery copy and verify detection. Record elapsed time, scope, evidence. Roll back image only if schema compatible; otherwise switch to verified isolated restore with approval. No overwrite of original database.

## Acceptance classification
Rows 1–48, 50–52, 54–56: verified within existing scoped automated evidence (not full release acceptance). Rows 49,53: partially verified, hosted infrastructure blocked. Physical device and assistive technology verification pending across applicable rows. See prior report for 15 executable manual cases M01–M15, all unexecuted. No new hosted results. 52 backend skips matched later passing SQL tests; 10 management skips viewport-specific; seven lint warnings outside changed files. Existing Campus #245 b01f1aa schema rehearsal 110 checksums, seven preserved tables; full combined auth/application acceptance not certified.

## Next
Fresh CI for new preflight/tests, full security review and final architecture comparison, confirm latest Campus revision, hosted tests 49/53, manual acceptance and explicit review/merge approval. Prior CI is historical for this new head. AGENT 2 remains exclusive; successor requires explicit transfer.
