# Connection gate — Android financial LAB

Evidence: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49867386475
Revision: 6c8a2aead591ffa7d752236d94897fbf4a402e50.
Seven synthetic end-to-end cases and four injected native-transport cases passed. The seven overlap with the earlier 39-case run; total distinct cases across those suites: 43.

## Current gap
The validated HTTPS handler deliberately accepts only loopback sockets and a reserved .invalid hostname. The new mobile transport maps the logical .invalid URL to an explicitly configured lab HTTPS origin. It is not yet wired into a compiled APK and there is no approved reachable lab endpoint. Do not remove the loopback guards or map a public host directly to this handler.

## Required connected rehearsal
1. Choose a dedicated controlled laboratory hostname and hosting environment, separately from production and the existing Supabase project.
2. Implement and review a dedicated gateway with authenticated synthetic sessions, bounded request streams, TLS certificate/hostname validation, a read-only protocol and restricted access; no public exposure of the existing loopback harness.
3. Keep the server-side authority, session map, fixture repository and certificates outside the APK. Never embed a bearer token, signing secret or private certificate key.
4. Compile an independently identified connected candidate using an exact approved lab origin and Expo SDK 54 native streaming fetch; default to disabled. Reject redirects, non-HTTPS, unexpected response metadata and oversized responses. No financial writes.
5. Test first on an isolated endpoint, then on the physical device: valid read, unauthorized read, timeout, airplane mode, background/logout, invalid certificate and attempted redirect. Record exact source revision and APK digest.

No hosting, DNS, certificates, native-network tests, production credentials or real-money transactions have been provisioned or executed. The existing offline APK remains unchanged.
