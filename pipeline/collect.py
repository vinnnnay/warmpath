"""Step 1: Collect raw snapshots from permitted public sources only.

Sources:
1. Hand-curated verified Indian startups shortlist (`curated_seed.py`)
2. Y Combinator OSS public JSON (`yc-oss.github.io/api/companies/all.json`), filtered to India
3. Wikidata SPARQL CC0 endpoint for Indian startups/founders
4. GitHub public REST API (unauthenticated, cached to data/raw/github_orgs.json)
5. Official company websites (respecting robots.txt and rate limits)

Every source records an explicit `terms_status` in `data/raw/sources_manifest.json`.
"""

import json
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import requests

from config import (
    DOMAIN_DELAY_SECONDS,
    PERMITTED_SOURCES,
    REQUEST_TIMEOUT,
    USER_AGENT,
    is_forbidden_url,
)
from curated_seed import CURATED_STARTUPS, REJECTED_EXAMPLES

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)

INDIA_LOC_TOKENS = (
    "india",
    "bengaluru",
    "bangalore",
    "mumbai",
    "delhi",
    "gurgaon",
    "gurugram",
    "noida",
    "hyderabad",
    "chennai",
    "pune",
    "kochi",
    "ahmedabad",
    "jaipur",
    "surat",
    "kolkata",
)

_robots_cache: dict[str, RobotFileParser | None] = {}
_last_domain_hit: dict[str, float] = {}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def rate_limit_host(host: str) -> None:
    now = time.time()
    prev = _last_domain_hit.get(host, 0.0)
    wait = DOMAIN_DELAY_SECONDS - (now - prev)
    if wait > 0:
        time.sleep(wait)
    _last_domain_hit[host] = time.time()


def can_fetch_respecting_robots(url: str) -> tuple[bool, str]:
    """Check forbidden domains and live robots.txt before fetching any company URL."""
    if is_forbidden_url(url):
        return False, "forbidden_domain_policy"
    parsed = urlparse(url)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    if origin not in _robots_cache:
        robots_url = urljoin(origin, "/robots.txt")
        rp = RobotFileParser()
        try:
            rate_limit_host(parsed.netloc)
            resp = requests.get(
                robots_url,
                headers={"User-Agent": USER_AGENT},
                timeout=(3, 4),
            )
            if resp.status_code == 200:
                rp.parse(resp.text.splitlines())
                _robots_cache[origin] = rp
            elif resp.status_code in (401, 403):
                _robots_cache[origin] = None
                return False, f"robots_http_{resp.status_code}"
            else:
                # 404 or no robots.txt -> allowed with rate limit
                rp.parse([])
                _robots_cache[origin] = rp
        except Exception:
            _robots_cache[origin] = None
            return False, "robots_unreachable"
    rp = _robots_cache[origin]
    if rp is None:
        return False, "robots_disallowed_or_unreachable"
    allowed = rp.can_fetch(USER_AGENT, url)
    return allowed, ("allowed" if allowed else "disallowed_by_robots_txt")


def collect_yc_oss_india() -> dict:
    """Fetch public MIT-licensed YC OSS directory JSON and filter to India-based active companies."""
    url = "https://yc-oss.github.io/api/companies/all.json"
    out_path = RAW_DIR / "yc_india.json"
    try:
        resp = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=15)
        resp.raise_for_status()
        all_cos = resp.json()
        india_cos = []
        for c in all_cos:
            if c.get("status") == "Inactive":
                continue
            loc = " ".join(
                [
                    str(c.get("all_locations") or ""),
                    " ".join(c.get("regions") or []),
                ]
            ).lower()
            if any(tok in loc for tok in INDIA_LOC_TOKENS):
                india_cos.append(
                    {
                        "name": c.get("name"),
                        "slug": c.get("slug"),
                        "website": c.get("website"),
                        "all_locations": c.get("all_locations"),
                        "batch": c.get("batch"),
                        "one_liner": c.get("one_liner"),
                        "long_description": c.get("long_description"),
                        "tags": c.get("tags") or [],
                        "industries": c.get("industries") or [],
                        "team_size": c.get("team_size"),
                        "stage": c.get("stage"),
                        "isHiring": c.get("isHiring"),
                        "yc_url": c.get("url"),
                    }
                )
        payload = {
            "source_url": url,
            "terms_status": "permitted_open_mit_mirror",
            "fetched_at": utc_now_iso(),
            "count": len(india_cos),
            "companies": india_cos,
        }
        out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        return {"status": "ok", "count": len(india_cos)}
    except Exception as exc:
        if out_path.exists():
            cached = json.loads(out_path.read_text(encoding="utf-8"))
            return {"status": "cached", "count": cached.get("count", 0), "note": str(exc)}
        out_path.write_text(
            json.dumps(
                {
                    "source_url": url,
                    "terms_status": "permitted_open_mit_mirror",
                    "fetched_at": utc_now_iso(),
                    "count": 0,
                    "error": str(exc),
                    "companies": [],
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        return {"status": "error", "count": 0, "note": str(exc)}


def collect_wikidata_indian_startups() -> dict:
    """Query Wikidata SPARQL (CC0) for Indian tech companies with websites and founders."""
    endpoint = "https://query.wikidata.org/sparql"
    out_path = RAW_DIR / "wikidata_india.json"
    query = """
    SELECT DISTINCT ?companyLabel ?website ?inception ?hqLabel ?founderLabel WHERE {
      ?company wdt:P17 wd:Q668 ;
               wdt:P856 ?website .
      { ?company wdt:P31/wdt:P279* wd:Q129238 } UNION { ?company wdt:P31/wdt:P279* wd:Q4830453 }
      OPTIONAL { ?company wdt:P571 ?inception . }
      OPTIONAL { ?company wdt:P159 ?hq . }
      OPTIONAL { ?company wdt:P112 ?founder . }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }
    LIMIT 120
    """
    try:
        resp = requests.get(
            endpoint,
            params={"query": query, "format": "json"},
            headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json"},
            timeout=15,
        )
        resp.raise_for_status()
        bindings = resp.json().get("results", {}).get("bindings", [])
        rows = []
        for b in bindings:
            rows.append(
                {
                    "name": b.get("companyLabel", {}).get("value"),
                    "website": b.get("website", {}).get("value"),
                    "inception": b.get("inception", {}).get("value", "")[:4],
                    "hq": b.get("hqLabel", {}).get("value"),
                    "founder": b.get("founderLabel", {}).get("value"),
                }
            )
        payload = {
            "source_url": endpoint,
            "terms_status": "permitted_cc0_public_api",
            "fetched_at": utc_now_iso(),
            "count": len(rows),
            "records": rows,
        }
        out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        return {"status": "ok", "count": len(rows)}
    except Exception as exc:
        if out_path.exists():
            cached = json.loads(out_path.read_text(encoding="utf-8"))
            return {"status": "cached", "count": cached.get("count", 0), "note": str(exc)}
        out_path.write_text(
            json.dumps(
                {
                    "source_url": endpoint,
                    "terms_status": "permitted_cc0_public_api",
                    "fetched_at": utc_now_iso(),
                    "count": 0,
                    "error": str(exc),
                    "records": [],
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        return {"status": "error", "count": 0, "note": str(exc)}


def collect_curated_snapshot() -> dict:
    """Write the hand-curated shortlist and rejected examples to data/raw/."""
    out_path = RAW_DIR / "curated_shortlist.json"
    payload = {
        "source_url": "local://pipeline/curated_seed.py",
        "terms_status": "permitted_manual_curation",
        "fetched_at": utc_now_iso(),
        "count": len(CURATED_STARTUPS),
        "rejected_count": len(REJECTED_EXAMPLES),
        "startups": CURATED_STARTUPS,
        "rejected_examples": REJECTED_EXAMPLES,
    }
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return {"status": "ok", "count": len(CURATED_STARTUPS)}


def write_sources_manifest(results: dict) -> None:
    manifest = {
        "generated_at": utc_now_iso(),
        "policy": "Only open, public-API, CC0/MIT, or robots.txt-allowed official pages are accessed. Job boards and social networks forbidding scraping are strictly excluded.",
        "sources": [],
    }
    for src in PERMITTED_SOURCES:
        entry = dict(src)
        if src["id"] in results:
            entry["last_run"] = results[src["id"]]
        manifest["sources"].append(entry)
    (RAW_DIR / "sources_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")


def main() -> None:
    print("[collect] Saving hand-curated shortlist...")
    curated_res = collect_curated_snapshot()
    print(f"  curated: {curated_res}")

    print("[collect] Querying YC OSS public directory (India)...")
    yc_res = collect_yc_oss_india()
    print(f"  yc_oss: {yc_res}")

    print("[collect] Querying Wikidata SPARQL (CC0)...")
    wd_res = collect_wikidata_indian_startups()
    print(f"  wikidata: {wd_res}")

    write_sources_manifest(
        {
            "hand_curated_shortlist": curated_res,
            "yc_oss_directory": yc_res,
            "wikidata_sparql": wd_res,
        }
    )
    print("[collect] Wrote data/raw/sources_manifest.json")


if __name__ == "__main__":
    main()
