#!/usr/bin/env bash
# Private Android/Termux station only. No hosted writes or uploads.
# Run only for the explicitly identified DEMO project, never for production.
set -euo pipefail
umask 077
export LC_ALL=C
for tool in pg_dump pg_restore gpg sha256sum mktemp; do
  command -v "$tool" >/dev/null || { printf 'Missing local tool: %s\n' "$tool" >&2; exit 2; }
done
major=$(pg_dump --version | awk '{split($NF,v,"."); print v[1]}')
[[ "$major" =~ ^[0-9]+$ ]] && (( major >= 17 )) || { echo 'PostgreSQL client 17 or newer required.' >&2; exit 2; }
# Remove inherited connection/service overrides. Do not accept a URI/password as an argument.
unset PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGPASSWORD PGPASSFILE PGSERVICE PGSERVICEFILE PGOPTIONS PGSSLMODE PGSSLROOTCERT PGSSLKEY PGSSLCERT PGSSLCRL PGSSLCRLDIR PGTARGETSESSIONATTRS
printf 'From the DEMO dashboard Connect > Session pooler, enter only the Host and User.\n'
read -r -p 'Host: ' host
read -r -p 'User: ' dbuser
[[ "$host" =~ ^[a-z0-9-]+([.][a-z0-9-]+)*[.]pooler[.]supabase[.]com$ ]] || { echo 'Expected official Supabase pooler hostname.' >&2; exit 2; }
[[ "$dbuser" =~ ^postgres[.][a-z0-9]+$ ]] || { echo 'Expected project-specific postgres pooler user.' >&2; exit 2; }
read -r -p 'Confirm this is the DEMO project, not financial LAB or production (type DEMO): ' confirm
[[ "$confirm" == DEMO ]] || exit 2
# Use the certificate obtained directly from the authenticated DEMO dashboard.
ca="$HOME/supabase-ca.crt"
[[ -f "$ca" && ! -L "$ca" && -r "$ca" && -s "$ca" ]] || { echo 'Copy the official project CA to ~/supabase-ca.crt first. Do not disable TLS verification.' >&2; exit 2; }
dir="$HOME/mwd-private-backups"
mkdir -p -- "$dir"
[[ ! -L "$dir" ]] || exit 2
chmod 700 -- "$dir"
work=$(mktemp -d "$dir/.export.XXXXXXXX")
cleanup() { rm -f -- "$work/archive.dump" "$work/archive.dump.gpg"; rmdir -- "$work" 2>/dev/null || true; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
export PGSSLMODE=verify-full PGSSLROOTCERT="$ca" PGCONNECT_TIMEOUT=15
printf 'Enter your database password at the PostgreSQL prompt (hidden). Never send it in chat.\n'
pg_dump -h "$host" -p 5432 -U "$dbuser" -d postgres -W -Fc --file="$work/archive.dump"
[[ -s "$work/archive.dump" ]] || exit 1
pg_restore --list "$work/archive.dump" >/dev/null
printf 'Choose a strong encryption passphrase at the GPG prompt. Keep it separately.\n'
export GPG_TTY="$(tty)"
gpg --pinentry-mode loopback --no-symkey-cache --symmetric --cipher-algo AES256 --output "$work/archive.dump.gpg" "$work/archive.dump"
[[ -s "$work/archive.dump.gpg" ]] || exit 1
original_hash=$(sha256sum < "$work/archive.dump" | cut -d ' ' -f 1)
decoded_hash=$(gpg --pinentry-mode loopback --no-symkey-cache --decrypt "$work/archive.dump.gpg" | sha256sum | cut -d ' ' -f 1)
[[ "$original_hash" == "$decoded_hash" ]] || { echo 'Encrypted round trip mismatch.' >&2; exit 1; }
name="DEMO-$(date -u +%Y%m%dT%H%M%SZ)-${work##*.}.dump.gpg"
mv -- "$work/archive.dump.gpg" "$dir/$name"
printf 'PASS: encrypted logical archive generated; TOC readable; encryption round trip matched.\n'
printf 'Private file: %s\n' "$dir/$name"
printf 'PENDING: independent compatible restore, full data/Auth/Storage scope, private off-device encrypted copy. Do not upload to GitHub or send in chat.\n'
