#!/usr/bin/env bash
# Runs only inside the disposable PostgreSQL 16 service in the browser workflow.
set -euo pipefail
export PGUSER=brightway PGDATABASE=brightway_jobs_test
umask 077
work=$(mktemp -d)
trap 'rm -f "$work/phase2.dump" "$work/source" "$work/restored"; rmdir "$work"' EXIT
sql() {
  psql -XAt -v ON_ERROR_STOP=1 -c "$1"
}
test "$(sql 'SELECT current_database()')" = brightway_jobs_test
test "$(sql "SELECT count(*) FROM \"ChallengeChange\" WHERE action='QUALIFY'")" -gt 0
test "$(sql "SELECT count(*) FROM \"ChallengeChange\" WHERE action='SUBMIT' AND snapshot->>'round'='2'")" -gt 0
project_rows() {
  # Include every public table in the quiescent synthetic database.
  psql -XAt -v ON_ERROR_STOP=1 <<'SQL'
SELECT format('SELECT %L, count(*), encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text, chr(10) ORDER BY to_jsonb(t)::text COLLATE "C"), ''''), ''UTF8'')), ''hex'') FROM %I.%I AS t', tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename COLLATE "C"
\gexec
SQL
  for table in ChallengeEntry ChallengeSeat ChallengeChange ChallengeAsset PlatformNotification; do
    count=$(sql "SELECT count(*) FROM \"$table\"")
    test "$count" -gt 0
    echo "$table $count"
    sql "SELECT to_jsonb(t)::text FROM \"$table\" t ORDER BY 1"
  done
}
project_rows > "$work/source"
pg_dump --format=custom --file="$work/phase2.dump"
createdb brightway_phase2_restore
pg_restore --exit-on-error --no-owner --dbname=brightway_phase2_restore "$work/phase2.dump"
export PGDATABASE=brightway_phase2_restore
project_rows > "$work/restored"
cmp -s "$work/source" "$work/restored"
echo "Populated Challenges restore matched all rows including assets, finals and notifications"
