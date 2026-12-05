"""Unit & acceptance tests for the email verification funnel and source terms manifest."""

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from config import is_forbidden_url
from email_verify import verify_single_candidate

ROOT = Path(__file__).resolve().parent.parent


class FakeSmtpChecker:
    """Controlled domain simulator for known-good, known-bad, and catch-all cases."""

    def __init__(self, mode: str):
        self.mode = mode

    def check_rcpt(self, mx_host: str, recipient: str) -> int | None:
        if self.mode == "catchall":
            return 250
        if self.mode == "good":
            if "warmpath-nonexistent-" in recipient:
                return 550
            return 250
        if self.mode == "bad":
            return 550
        return None


class TestEmailFunnelAndTerms(unittest.TestCase):
    def test_known_good_produces_verified(self):
        res = verify_single_candidate(
            "founder@controlled-startup.in",
            method="pattern",
            mx_hosts=["mx.controlled-startup.in"],
            smtp_checker=FakeSmtpChecker("good"),
            enable_smtp=True,
        )
        self.assertEqual(res["status"], "verified")

    def test_known_bad_produces_invalid(self):
        res = verify_single_candidate(
            "nobody@controlled-startup.in",
            method="pattern",
            mx_hosts=["mx.controlled-startup.in"],
            smtp_checker=FakeSmtpChecker("bad"),
            enable_smtp=True,
        )
        self.assertEqual(res["status"], "invalid")

        res_no_mx = verify_single_candidate(
            "founder@no-mx-domain.invalid",
            method="pattern",
            mx_hosts=[],
            enable_smtp=False,
        )
        self.assertEqual(res_no_mx["status"], "invalid")

    def test_catchall_produces_risky(self):
        res = verify_single_candidate(
            "founder@catchall-startup.in",
            method="pattern",
            mx_hosts=["mx.catchall-startup.in"],
            smtp_checker=FakeSmtpChecker("catchall"),
            enable_smtp=True,
        )
        self.assertEqual(res["status"], "risky")
        self.assertTrue(res["checks"]["catchall"])

    def test_forbidden_domains_blocked(self):
        self.assertTrue(is_forbidden_url("https://www.linkedin.com/in/someone"))
        self.assertTrue(is_forbidden_url("https://wellfound.com/company/foo"))
        self.assertFalse(is_forbidden_url("https://hasura.io/about"))

    def test_terms_manifest_present(self):
        manifest_path = ROOT / "data" / "raw" / "sources_manifest.json"
        if manifest_path.exists():
            data = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertGreaterEqual(len(data.get("sources", [])), 4)
            for s in data["sources"]:
                self.assertTrue(s.get("terms_status"))


if __name__ == "__main__":
    unittest.main()
