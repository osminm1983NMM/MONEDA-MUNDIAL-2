#!/usr/bin/env python3
"""CI-only real psql protocol rehearsal, two synthetic loopback clusters."""
import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
from unittest.mock import patch

path = Path(__file__).resolve().parents[2] / "scripts/check-demo-recovery-identity.py"
spec = importlib.util.spec_from_file_location("identity", path)
identity = importlib.util.module_from_spec(spec)
spec.loader.exec_module(identity)


def write_services(path, target_port):
    # These ports and credentials belong only to the workflow's disposable services.
    content = (
        "[mwd_demo_source]\n"
        "host=127.0.0.1\nport=55431\ndbname=mwd_identity_fixture\n"
        "user=postgres\npassword=fixture-only\nsslmode=disable\n"
        "[mwd_demo_isolated_restore]\n"
        f"host=127.0.0.1\nport={target_port}\ndbname=mwd_identity_fixture\n"
        "user=postgres\npassword=fixture-only\nsslmode=disable\n"
    )
    path.write_text(content, encoding="ascii")
    path.chmod(0o600)


def require_refusal(fn, error_type, fragment=None):
    try:
        fn()
    except error_type as exc:
        if fragment and fragment not in str(exc):
            raise AssertionError("Unexpected refusal reason") from None
        return
    raise AssertionError("Expected refusal")


def main():
    if os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("MWD_IDENTITY_FIXTURE") != "two-local-pg17":
        raise SystemExit("Disposable CI fixture required")
    env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
    with tempfile.TemporaryDirectory(prefix="mwd-identity-fixture-") as tmp:
        service_file = Path(tmp) / "services.conf"
        env.update(PGSERVICEFILE=str(service_file), PGPASSFILE=str(Path(tmp) / "no-password-file"), PGCONNECT_TIMEOUT="4")
        with patch.dict(os.environ, env, clear=True):
            # Keep the real cloud guard active; never call the private operational entry point.
            with patch.object(identity.subprocess, "run") as run:
                require_refusal(identity.check, ValueError, "cloud")
                run.assert_not_called()
            print("PASS private recovery entry point remains blocked in CI")
            write_services(service_file, 55432)
            source, target = (identity.inspect(service) for service in identity.SERVICES)
            identity.validate_pair(source, target)
            print("PASS real psql distinct PostgreSQL 17 clusters with read-only transaction")
            # Same instance reached through two independently named connection profiles.
            write_services(service_file, 55431)
            source, target = (identity.inspect(service) for service in identity.SERVICES)
            require_refusal(lambda: identity.validate_pair(source, target), ValueError, "Same cluster")
            print("PASS real psql same-cluster alias refused")
            # Authentication failure on the existing local fixture; no external connection.
            write_services(service_file, 55432)
            service_file.write_text(service_file.read_text().replace("password=fixture-only", "password=invalid-fixture-password"), encoding="ascii")
            require_refusal(lambda: identity.inspect(identity.SERVICES[1]), subprocess.CalledProcessError)
            print("PASS real psql authentication failure refused without raw output")


if __name__ == "__main__":
    main()
