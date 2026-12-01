#!/usr/bin/env bash
# Controlled local rehearsal only. Never connects to hosted PostgreSQL.
set -euo pipefail
umask 077
export LC_ALL=C
root="$HOME/mwd-restore-test"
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
  rm -f -- "$work/toc" "$work/selected" "$work/restore.log"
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
psql "${local_args[@]}" -X -qAt -v ON_ERROR_STOP=1 -d "$testdb" -c "SELECT schemaname,count(*) FROM pg_tables WHERE schemaname IN ('auth','storage','public','supabase_migrations','realtime') OR schemaname LIKE 'mwd_%' GROUP BY schemaname ORDER BY schemaname;"
echo 'PASS: PARTIAL LOCAL RESTORE (Vault and publications/subscriptions excluded; event triggers disabled, role attributes, managed Auth/Storage and data completeness not certified).'
echo 'Disposable database will be removed and local server stopped. Encrypted backups unchanged.'
