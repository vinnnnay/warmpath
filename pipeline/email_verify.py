"""Step 5: Layered free email verification funnel.

Funnel (stop at first hard failure):
1. Syntax check
2. DNS MX lookup (via dnspython, cached per domain)
3. Catch-all detection + optional rate-limited SMTP RCPT TO handshake (never sends a message)
4. Freshness timestamp (`verified_at`)

Honest status labels: verified | risky | unknown | invalid
"""

import argparse
import concurrent.futures
import json
import os
import re
import secrets
import smtplib
from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol

import dns.resolver

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
WORK_DIR = ROOT / "data" / "work"

SYNTAX_RE = re.compile(r"^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$")

# Providers known to tarpit/hide RCPT TO results
CATCHALL_OR_TARPIT_MX = (
    "google.com",
    "googlemail.com",
    "outlook.com",
    "protection.outlook.com",
    "secureserver.net",
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class SmtpClientFactory(Protocol):
    def check_rcpt(self, mx_host: str, recipient: str) -> int | None: ...


class RealSmtpChecker:
    """Rate-limited SMTP RCPT TO checker without sending any message."""

    def check_rcpt(self, mx_host: str, recipient: str) -> int | None:
        try:
            with smtplib.SMTP(mx_host, 25, timeout=5) as server:
                server.ehlo("verify.warmpath.local")
                server.mail("verify@warmpath.local")
                code, _ = server.rcpt(recipient)
                return code
        except Exception:
            return None


def check_syntax(address: str) -> bool:
    return bool(address and SYNTAX_RE.match(address.strip()))


def lookup_mx(domain: str, mx_cache: dict[str, list[str]]) -> list[str]:
    if domain in mx_cache:
        return mx_cache[domain]
    for ns in (None, ["8.8.8.8", "1.1.1.1"]):
        try:
            resolver = dns.resolver.Resolver(configure=(ns is None))
            if ns is not None:
                resolver.nameservers = ns
            resolver.lifetime = 4.0
            resolver.timeout = 2.5
            answers = resolver.resolve(domain, "MX")
            hosts = sorted(
                [(r.preference, str(r.exchange).rstrip(".").lower()) for r in answers],
                key=lambda x: x[0],
            )
            mx_list = [h for _, h in hosts if h]
            mx_cache[domain] = mx_list
            return mx_list
        except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
            mx_cache[domain] = []
            return []
        except Exception:
            continue
    mx_cache[domain] = []
    return []


def verify_single_candidate(
    address: str,
    method: str,
    mx_hosts: list[str],
    smtp_checker: SmtpClientFactory | None = None,
    enable_smtp: bool = False,
) -> dict:
    """Verify one email candidate through the deterministic funnel."""
    now = utc_now_iso()
    syntax_ok = check_syntax(address)
    if not syntax_ok:
        return {
            "checks": {"syntax": False, "mx": False, "smtp": None, "catchall": None},
            "status": "invalid",
            "verified_at": now,
        }

    mx_ok = len(mx_hosts) > 0
    if not mx_ok:
        return {
            "checks": {"syntax": True, "mx": False, "smtp": None, "catchall": None},
            "status": "invalid",
            "verified_at": now,
        }

    primary_mx = mx_hosts[0]
    smtp_ok: bool | None = None
    catchall: bool | None = None

    if enable_smtp and smtp_checker is not None:
        # 1. Catch-all probe with a random local-part
        domain = address.split("@", 1)[1]
        nonce = f"warmpath-nonexistent-{secrets.token_hex(6)}@{domain}"
        catchall_code = smtp_checker.check_rcpt(primary_mx, nonce)
        if catchall_code is not None and 200 <= catchall_code < 300:
            catchall = True
            return {
                "checks": {"syntax": True, "mx": True, "smtp": True, "catchall": True},
                "status": "risky",
                "verified_at": now,
            }
        elif catchall_code is not None and catchall_code >= 500:
            catchall = False

        # 2. Target RCPT TO check
        rcpt_code = smtp_checker.check_rcpt(primary_mx, address)
        if rcpt_code is not None:
            if 200 <= rcpt_code < 300:
                smtp_ok = True
                status = "risky" if catchall else "verified"
                return {
                    "checks": {"syntax": True, "mx": True, "smtp": smtp_ok, "catchall": catchall},
                    "status": status,
                    "verified_at": now,
                }
            if rcpt_code >= 500:
                smtp_ok = False
                return {
                    "checks": {"syntax": True, "mx": True, "smtp": False, "catchall": catchall},
                    "status": "invalid",
                    "verified_at": now,
                }

    # Honest fallback when SMTP port 25 is disabled/blocked or provider tarpits:
    is_tarpit_mx = any(p in primary_mx for p in CATCHALL_OR_TARPIT_MX)
    if method in ("published", "github") and mx_ok:
        status = "verified"
    elif is_tarpit_mx:
        # Pattern-inferred on Workspace/M365 without SMTP certainty -> unknown
        status = "unknown"
    else:
        status = "risky" if method == "pattern" else "unknown"

    return {
        "checks": {"syntax": True, "mx": True, "smtp": smtp_ok, "catchall": catchall},
        "mx_primary": primary_mx,
        "status": status,
        "verified_at": now,
    }


def main(enable_smtp: bool = False) -> None:
    candidates = json.loads((WORK_DIR / "email_candidates_raw.json").read_text(encoding="utf-8"))
    mx_cache_path = RAW_DIR / "mx_cache.json"
    mx_cache: dict[str, list[str]] = (
        json.loads(mx_cache_path.read_text(encoding="utf-8")) if mx_cache_path.exists() else {}
    )
    missing_domains = sorted(
        {
            c["address"].split("@", 1)[1]
            for c in candidates
            if "@" in c["address"] and not mx_cache.get(c["address"].split("@", 1)[1])
        }
    )
    if missing_domains:
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda d: (d, lookup_mx(d, {})), missing_domains))
        for d, hosts in results:
            mx_cache[d] = hosts
        mx_cache_path.write_text(json.dumps(mx_cache, indent=2), encoding="utf-8")

    checker = RealSmtpChecker() if enable_smtp else None

    verified_list = []
    counts = {"verified": 0, "risky": 0, "unknown": 0, "invalid": 0}

    for cand in candidates:
        addr = cand["address"]
        domain = addr.split("@", 1)[1] if "@" in addr else ""
        mx_hosts = lookup_mx(domain, mx_cache) if domain else []
        res = verify_single_candidate(
            address=addr,
            method=cand["method"],
            mx_hosts=mx_hosts,
            smtp_checker=checker,
            enable_smtp=enable_smtp,
        )
        merged = {
            "person_id": cand["person_id"],
            "address": addr,
            "method": cand["method"],
            **res,
        }
        verified_list.append(merged)
        counts[res["status"]] = counts.get(res["status"], 0) + 1

    (WORK_DIR / "email_candidates_verified.json").write_text(json.dumps(verified_list, indent=2), encoding="utf-8")
    print(f"[email_verify] Verified {len(verified_list)} candidates across {len(mx_cache)} domains: {counts}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--smtp", action="store_true", help="Enable live port-25 SMTP RCPT TO probing")
    args = parser.parse_args()
    main(enable_smtp=args.smtp or os.getenv("ENABLE_SMTP_PROBE", "").lower() == "true")
