# Reads PostgreSQL pg_restore --data-only SQL using the default text COPY format.
# Outputs only relation names and row counts; no row values or SQL diagnostics.
# Restricted to simple lower-case identifiers. Unsupported forms fail closed.
function fail() { bad=1; exit 2 }
BEGIN { OFS="\t" }
active {
    if ($0 == "\\.") { active=0; next }
    counts[relation]++
    next
}
/^COPY[[:space:]]/ {
    if ($0 !~ /^COPY [a-z_][a-z_0-9]*\.[a-z_][a-z_0-9]* \(.*\) FROM stdin;$/) fail()
    relation=$2
    if (relation in counts) fail()
    counts[relation]=0
    active=1
    next
}
/^[[:space:]]*(COPY|INSERT|MERGE|UPDATE|DELETE|TRUNCATE)([[:space:]]|$)/ { fail() }
END {
    if (bad || active || length(counts)==0) {
        print "FAIL: unsupported or incomplete COPY stream" > "/dev/stderr"
        exit 2
    }
    for (relation in counts) print relation, counts[relation]
}
