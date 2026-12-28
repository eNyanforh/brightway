#!/usr/bin/env bash
# Only for the isolated browser job on PR 213. Read schema and migrations
# from the pinned Campus checkout. No Campus application code runs here.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
test "${GITHUB_HEAD_REF:-}" = challenges-phase-2
test "$TEST_DATABASE_URL" = 'postgresql://brightway:ci-only-password@127.0.0.1:5432/brightway_jobs_test'
[[ "$PG_CONTAINER" =~ ^[a-f0-9]{12,64}$ ]]
campus=../campus-check/backend/prisma
echo "d70edf0d4adce8496163c470bb06683fbe3e7154568e43f6e74cf236ec7f0d38  $campus/schema.prisma" | sha256sum -c -
candidate=$(mktemp -d ./candidate.XXXXXX)
trap 'rm -rf "$candidate"' EXIT
cp -R prisma "$candidate/"
for migration in "$campus"/migrations/*/migration.sql; do
  folder=$(basename "$(dirname "$migration")")
  target="$candidate/prisma/migrations/$folder"
  if test -d "$target"; then
    cmp "$migration" "$target/migration.sql"
  else
    mkdir "$target"
    cp "$migration" "$target/migration.sql"
  fi
done
python3 - "$campus/schema.prisma" "$candidate/prisma/schema.prisma" <<'PY'
from pathlib import Path
import hashlib, sys
campus, target = map(Path, sys.argv[1:])
combined = campus.read_text()
base, extra = target.read_text().split('\nmodel ChallengeEntry {')
for model, relation in [('Account', '  seats ChallengeSeat[]'), ('Opportunity', '  entries ChallengeEntry[]')]:
    prefix = 'model ' + model + ' {\n'
    assert combined.count(prefix) == 1 and base.count(prefix + relation + '\n') == 1
    combined = combined.replace(prefix, prefix + relation + '\n')
    base = base.replace(prefix + relation + '\n', prefix)
assert hashlib.sha256(base.encode()).hexdigest() == 'da9e7a18b81b0706e4410ce76bb654916222daadb38f0c37b01d87e0e32c3385'
target.write_text(combined + '\nmodel ChallengeEntry {' + extra)
PY
# Use an isolated config so Prisma reads the combined migration directory.
cp prisma.config.ts "$candidate/"
prisma_check() {
  npx --no-install prisma "$@" --config "$candidate/prisma.config.ts"
}
prisma_check validate
prisma_check generate
sql() {
  docker exec "$PG_CONTAINER" psql -XAt -U brightway -d "$1" -v ON_ERROR_STOP=1 -c "$2"
}
snapshot() {
  for table in ChallengeEntry ChallengeChange ChallengeSeat ChallengeAsset PlatformNotification Opportunity OpportunityApplication; do
    test "$(sql "$1" "SELECT count(*) FROM \"$table\"")" -gt 0
    sql "$1" "SELECT to_jsonb(t)::text FROM \"$table\" t ORDER BY 1" | sha256sum
  done
}
snapshot brightway_phase2_restore > "$candidate/before"
sql brightway_jobs_test 'CREATE DATABASE brightway_combined_test'
base="${TEST_DATABASE_URL%/*}"
for database in brightway_combined_test brightway_phase2_restore; do
  export DIRECT_URL="$base/$database" DATABASE_URL="$base/$database"
  prisma_check migrate deploy
  prisma_check migrate status
  sql "$database" 'SELECT migration_name,checksum FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY 1' > "$candidate/$database"
  test "$(wc -l < "$candidate/$database")" -eq 110
done
cmp "$candidate/brightway_combined_test" "$candidate/brightway_phase2_restore"
snapshot brightway_phase2_restore > "$candidate/after"
cmp "$candidate/before" "$candidate/after"
echo "Combined 110 migrations matched. Populated upgrade preserved seven tables."
export TEST_DATABASE_URL="$base/brightway_combined_test"
export DATABASE_URL="$TEST_DATABASE_URL" DIRECT_URL="$TEST_DATABASE_URL"
node --test test/opportunities.database.test.js
