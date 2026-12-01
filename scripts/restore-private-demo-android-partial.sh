#!/usr/bin/env bash
# Controlled local rehearsal only. Never connects to hosted PostgreSQL.
set -euo pipefail
umask 077
export LC_ALL=C
root="$HOME/mwd-restore-test"
counter="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/count-private-copy-rows.awk"
[[ -r "$counter" ]] || { echo 'FAIL: private row counter missing'; exit 2; }
[[ -d "$root/data" && -S "$root/.s.PGSQL.55432" ]] || { echo 'FAIL: local test server not ready'; exit 2; }
for var in $(compgen -v PG || true); do unset "$var"; done
local_args=(-h "$root" -p 55432 -U postgres -w)
db() { psql "${local_args[@]}" -X -qAt -v ON_ERROR_STOP=1 -d postgres "$@"; }
[[ "$(db -c 'SHOW listen_addresses')" == "" && "$(db -c 'SHOW data_directory')" == "$root/data" ]] || { echo 'FAIL: isolation check'; exit 2; }
[[ "$(db -c 'SHOW event_triggers')" == "off" ]] || { echo 'FAIL: start the isolated server with event_triggers=false'; exit 2; }
shopt -s nullglob
files=("$HOME"/mwd-private-backups/DEMO-*.dump.gpg)
[[ ${#files[@]} -eq 1 ]] || { echo 'FAIL: expected exactly one encrypted DEMO archive'; exit 2; }
work=$(mktemp -d "$root/rehearsal.XXXXXXXX")
testdb="mwd_restore_$(date -u +%Y%m%d%H%M%S)_$$"
created=0
cleanup() {
  if (( created )); then
    if ! dropdb "${local_args[@]}" "$testdb" >/dev/null 2>&1; then echo 'WARNING: private test DB cleanup failed'; fi
  fi
  if ! pg_ctl -D "$root/data" -m fast -w stop >/dev/null 2>&1; then echo 'WARNING: local server stop failed'; fi
  rm -f -- "$work/toc" "$work/selected" "$work/restore.log" "$work/expected" "$work/actual" "$work/toc-relations" "$work/expected-relations"
  rmdir -- "$work" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
export GPG_TTY="$(tty)"
echo 'Enter the BACKUP encryption passphrase if prompted (not the database password).'
if ! gpg --pinentry-mode loopback --no-symkey-cache --decrypt "${files[0]}" | { pg_restore -l > "$work/toc"; status=$?; cat >/dev/null; exit "$status"; }; then echo 'FAIL: archive inventory'; exit 1; fi
awk '!/[[:space:]](vault|supabase_vault)([[:space:]]|$)/' "$work/toc" > "$work/selected"
excluded=$(awk '/^[0-9]+;/ && /[[:space:]](vault|supabase_vault)([[:space:]]|$)/ {n++} END {print n+0}' "$work/toc")
(( excluded > 0 )) || { echo 'FAIL: expected Vault entries not found'; exit 1; }
echo "Vault-related TOC entries excluded: $excluded"
# Names only, from hosted catalog; NOLOGIN placeholder roles, not original attributes/memberships.
db >/dev/null <<'SQL'
DO $roles$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated','authenticator','dashboard_user','pgbouncer','service_role','supabase_admin','supabase_auth_admin','supabase_etl_admin','supabase_privileged_role','supabase_read_only_user','supabase_realtime_admin','supabase_replication_admin','supabase_storage_admin']
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN',r);
    END IF;
  END LOOP;
END
$roles$;
ALTER ROLE supabase_admin SUPERUSER NOLOGIN;
SQL
createdb "${local_args[@]}" -T template0 "$testdb"
created=1
echo 'Restoring to a fresh private local database. No hosted access.'
if ! gpg --pinentry-mode loopback --no-symkey-cache --decrypt "${files[0]}" | pg_restore "${local_args[@]}" -d "$testdb" -L "$work/selected" --exit-on-error --single-transaction --no-publications --no-subscriptions >"$work/restore.log" 2>&1; then
  if grep -Eqi 'extension.*not available|could not open extension control file' "$work/restore.log"; then echo 'FAIL: missing local extension';
  elif grep -Eqi 'role .* does not exist' "$work/restore.log"; then echo 'FAIL: missing local role';
  elif grep -Eqi 'permission denied' "$work/restore.log"; then echo 'FAIL: restore permission mismatch';
  elif grep -Eqi 'does not exist' "$work/restore.log"; then echo 'FAIL: missing local dependency';
  else echo 'FAIL: restore or decryption failed'; fi
  echo 'No full restore approval. Original encrypted archive untouched.'
  exit 1
fi
# Read only data entries from the identical selected archive, not a later hosted snapshot.
echo 'Comparing restored row counts to the encrypted archive. Enter backup passphrase if prompted.'
if ! gpg --pinentry-mode loopback --no-symkey-cache --decrypt "${files[0]}" | pg_restore --data-only -L "$work/selected" --file=- 2>"$work/restore.log" | awk -f "$counter" | sort > "$work/expected"; then
  echo 'FAIL: archive row counter or decryption'; exit 1
fi
# Require exact relation coverage against selected TABLE DATA entries; fail on unsupported names.
awk '$4=="TABLE" && $5=="DATA" {
  if ($6 !~ /^[a-z_][a-z_0-9]*$/ || $7 !~ /^[a-z_][a-z_0-9]*$/) {bad=1; exit 2}
  print $6 "." $7; n++
} END {if (bad || !n) exit 2}' "$work/selected" | sort > "$work/toc-relations"
cut -f1 "$work/expected" > "$work/expected-relations"
cmp -s "$work/toc-relations" "$work/expected-relations" || { echo 'FAIL: archive table coverage mismatch'; exit 1; }
: > "$work/actual"
while IFS=$'\t' read -r relation expected; do
  [[ "$relation" =~ ^[a-z_][a-z_0-9]*\.[a-z_][a-z_0-9]*$ && "$expected" =~ ^[0-9]+$ ]] || { echo 'FAIL: unsupported table/count'; exit 1; }
  schema=${relation%%.*}; table=${relation#*.}
  count=$(psql "${local_args[@]}" -X -qAt -v ON_ERROR_STOP=1 -d "$testdb" -c "SELECT count(*) FROM ONLY \"$schema\".\"$table\";" 2>"$work/restore.log" </dev/null) || { echo 'FAIL: restored table count'; exit 1; }
  [[ "$count" =~ ^[0-9]+$ ]] || { echo 'FAIL: unexpected count'; exit 1; }
  printf '%s\t%s\n' "$relation" "$count" >> "$work/actual"
done < "$work/expected"
cmp -s "$work/expected" "$work/actual" || { echo 'FAIL: restored row counts differ from archive'; exit 1; }
printf 'PASS: ARCHIVE ROW COUNTS MATCH (%s selected relations)\n' "$(wc -l < "$work/expected" | tr -d '[:space:]')"
psql "${local_args[@]}" -X -qAt -v ON_ERROR_STOP=1 -d "$testdb" -c "SELECT schemaname,count(*) FROM pg_tables WHERE schemaname IN ('auth','storage','public','supabase_migrations','realtime') OR schemaname LIKE 'mwd_%' GROUP BY schemaname ORDER BY schemaname;"
echo 'PASS: PARTIAL LOCAL RESTORE (Vault and publications/subscriptions excluded; event triggers disabled, role attributes, managed Auth/Storage and full source data completeness not certified).'
echo 'Disposable database will be removed and local server stopped. Encrypted backups unchanged.'
