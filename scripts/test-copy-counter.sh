#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
printf '%s\n' 'COPY public.wallets (id, note) FROM stdin;' $'1\tfoo\\nbar' $'2\t\\N' '\.' 'COPY mwd_core.empty_table (id) FROM stdin;' '\.' 'SELECT pg_catalog.setval('\''public.seq'\'', 3, true);' > "$work/input"
awk -f count-private-copy-rows.awk "$work/input" | sort > "$work/actual"
printf '%s\n' $'mwd_core.empty_table\t0' $'public.wallets\t2' > "$work/expected"
cmp "$work/expected" "$work/actual"
echo 'PASS: nonempty and empty relations; escaped newline and null'
reject() { if awk -f count-private-copy-rows.awk "$work/input" > "$work/actual" 2>/dev/null; then echo 'FAIL: invalid stream accepted'; exit 1; fi; test ! -s "$work/actual"; }
printf '%s\n' 'COPY public.wallets (id) FROM stdin;' '1' > "$work/input"; reject; echo 'PASS: truncated stream rejected'
printf '%s\n' 'COPY "public"."wallets" (id) FROM stdin;' '1' '\.' > "$work/input"; reject; echo 'PASS: unsupported identifiers rejected'
printf '%s\n' 'INSERT INTO public.wallets VALUES (1);' > "$work/input"; reject; echo 'PASS: INSERT stream rejected'
printf '%s\n' 'COPY public.wallets (id) FROM stdin;' '\.' 'COPY public.wallets (id) FROM stdin;' '\.' > "$work/input"; reject; echo 'PASS: duplicate relation rejected'
printf '%s\n' '-- no table data' > "$work/input"; reject; echo 'PASS: empty inventory rejected'
