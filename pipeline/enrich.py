"""Step 3: Enrich startups & people via permitted GitHub API and robots.txt-checked company sites."""

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

from collect import can_fetch_respecting_robots, rate_limit_host
from config import REQUEST_TIMEOUT, USER_AGENT
from normalise import make_claim

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
WORK_DIR = ROOT / "data" / "work"

EMAIL_RE = re.compile(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def load_json_or(path: Path, default):
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return default


def enrich_github_org(org: str, cache: dict) -> dict | None:
    if not org:
        return None
    if org in cache:
        return cache[org]
    url = f"https://api.github.com/orgs/{org}/repos?sort=stars&per_page=5"
    try:
        resp = requests.get(
            url,
            headers={"User-Agent": USER_AGENT, "Accept": "application/vnd.github+json"},
            timeout=(3, 4),
        )
        if resp.status_code != 200:
            cache[org] = None
            return None
        repos = resp.json()
        langs = []
        top_repos = []
        for r in repos:
            if r.get("language") and r["language"] not in langs:
                langs.append(r["language"])
            top_repos.append(
                {
                    "name": r.get("name"),
                    "stars": r.get("stargazers_count", 0),
                    "description": r.get("description") or "",
                    "html_url": r.get("html_url"),
                }
            )
        info = {"org": org, "url": f"https://github.com/{org}", "languages": langs, "top_repos": top_repos}
        cache[org] = info
        return info
    except Exception:
        return None


def enrich_github_user(handle: str, cache: dict) -> dict | None:
    if not handle:
        return None
    if handle in cache:
        return cache[handle]
    url = f"https://api.github.com/users/{handle}"
    try:
        resp = requests.get(
            url,
            headers={"User-Agent": USER_AGENT, "Accept": "application/vnd.github+json"},
            timeout=(3, 4),
        )
        if resp.status_code != 200:
            cache[handle] = None
            return None
        u = resp.json()
        email = (u.get("email") or "").strip()
        if "noreply.github.com" in email.lower():
            email = ""
        info = {
            "login": handle,
            "url": u.get("html_url") or f"https://github.com/{handle}",
            "bio": (u.get("bio") or "").strip(),
            "company": (u.get("company") or "").strip(),
            "blog": (u.get("blog") or "").strip(),
            "public_email": email,
            "public_repos": u.get("public_repos", 0),
        }
        cache[handle] = info
        return info
    except Exception:
        return None


def probe_company_site(startup: dict, site_cache: dict) -> dict:
    """Respecting robots.txt, check home, /about, /contact, and /.well-known/security.txt for public info & emails."""
    sid = startup["id"]
    if sid in site_cache:
        return site_cache[sid]

    base_url = startup["url"]
    published_emails: set[str] = set()
    page_summary = ""
    robots_note = "not_checked"
    checked_urls = []

    paths = ["/", "/contact", "/.well-known/security.txt"]
    for p in paths:
        target = urljoin(base_url.rstrip("/") + "/", p.lstrip("/"))
        allowed, reason = can_fetch_respecting_robots(target)
        robots_note = reason
        if not allowed:
            if p == "/":
                # If root is blocked/unreachable, skip probing subpaths on this domain
                break
            continue
        try:
            rate_limit_host(startup["domain"])
            resp = requests.get(target, headers={"User-Agent": USER_AGENT}, timeout=(3, 4))
            if resp.status_code != 200:
                continue
            checked_urls.append(target)
            text = resp.text
            for em in EMAIL_RE.findall(text):
                em_l = em.lower()
                if em_l.startswith("u003e"):
                    em_l = em_l[5:]
                if (
                    not em_l.endswith((".png", ".jpg", ".svg", ".webp", ".css", ".js"))
                    and "sentry.io" not in em_l
                    and not em_l.endswith(("@company.com", "@domain.com", "@example.com", "@techcorp.com"))
                ):
                    published_emails.add(em_l)
            if p == "/" and not page_summary:
                soup = BeautifulSoup(text, "html.parser")
                meta = soup.find("meta", attrs={"name": "description"})
                if meta and meta.get("content"):
                    page_summary = meta["content"].strip()[:240]
                elif soup.title and soup.title.string:
                    page_summary = soup.title.string.strip()[:160]
        except Exception:
            continue

    result = {
        "startup_id": sid,
        "robots_status": robots_note,
        "checked_urls": checked_urls,
        "published_emails": sorted(published_emails)[:5],
        "meta_summary": page_summary,
        "observed_at": utc_now_iso(),
    }
    site_cache[sid] = result
    return result


def main(max_live_sites: int = 15, max_github_org_calls: int = 20, max_github_user_calls: int = 25) -> None:
    now = utc_now_iso()
    startups = json.loads((WORK_DIR / "startups_norm.json").read_text(encoding="utf-8"))
    people = json.loads((WORK_DIR / "people_norm.json").read_text(encoding="utf-8"))
    claims = json.loads((WORK_DIR / "claims_norm.json").read_text(encoding="utf-8"))

    gh_org_cache_path = RAW_DIR / "github_orgs_cache.json"
    gh_user_cache_path = RAW_DIR / "github_users_cache.json"
    site_cache_path = RAW_DIR / "company_sites_cache.json"

    gh_org_cache = load_json_or(gh_org_cache_path, {})
    gh_user_cache = load_json_or(gh_user_cache_path, {})
    site_cache = load_json_or(site_cache_path, {})

    gh_org_calls = 0
    gh_user_calls = 0
    site_calls = 0

    for st in startups:
        org = st.get("github_org") or ""
        if org and (org in gh_org_cache or gh_org_calls < max_github_org_calls):
            if org not in gh_org_cache:
                gh_org_calls += 1
            info = enrich_github_org(org, gh_org_cache)
            if info:
                for lang in info.get("languages", []):
                    if lang not in st["tech_signals"]:
                        st["tech_signals"].append(lang)
                    make_claim(claims, "startup", st["id"], "stack", lang, info["url"], now, 0.92)
                for repo in info.get("top_repos", [])[:2]:
                    if repo["stars"] >= 50:
                        make_claim(
                            claims,
                            "startup",
                            st["id"],
                            "shipped",
                            f"Open-source repo {repo['name']} ({repo['stars']}+ GitHub stars)",
                            repo["html_url"] or info["url"],
                            now,
                            0.95,
                        )
                if info["url"] not in st["sources"]:
                    st["sources"].append(info["url"])

        if st["id"] in site_cache or site_calls < max_live_sites:
            if st["id"] not in site_cache:
                site_calls += 1
            site_info = probe_company_site(st, site_cache)
            st["robots_status"] = site_info["robots_status"]
            st["published_emails"] = site_info["published_emails"]
            if site_info["meta_summary"]:
                make_claim(claims, "startup", st["id"], "writes_about", site_info["meta_summary"], st["url"], now, 0.88)

    for per in people:
        handle = per.get("github_handle") or ""
        if handle and (handle in gh_user_cache or gh_user_calls < max_github_user_calls):
            if handle not in gh_user_cache:
                gh_user_calls += 1
            uinfo = enrich_github_user(handle, gh_user_cache)
            if uinfo:
                if uinfo.get("public_email"):
                    per["github_public_email"] = uinfo["public_email"]
                if uinfo.get("bio"):
                    make_claim(claims, "person", per["id"], "writes_about", uinfo["bio"], uinfo["url"], now, 0.9)
                if uinfo.get("public_repos", 0) > 0:
                    make_claim(
                        claims,
                        "person",
                        per["id"],
                        "shipped",
                        f"{uinfo['public_repos']} public GitHub repositories",
                        uinfo["url"],
                        now,
                        0.92,
                    )

    gh_org_cache_path.write_text(json.dumps(gh_org_cache, indent=2), encoding="utf-8")
    gh_user_cache_path.write_text(json.dumps(gh_user_cache, indent=2), encoding="utf-8")
    site_cache_path.write_text(json.dumps(site_cache, indent=2), encoding="utf-8")

    (WORK_DIR / "startups_enriched.json").write_text(json.dumps(startups, indent=2), encoding="utf-8")
    (WORK_DIR / "people_enriched.json").write_text(json.dumps(people, indent=2), encoding="utf-8")
    (WORK_DIR / "claims_enriched.json").write_text(json.dumps(claims, indent=2), encoding="utf-8")
    print(f"[enrich] Enriched {len(startups)} startups, {len(people)} people, {len(claims)} claims (gh_orgs={gh_org_calls}, gh_users={gh_user_calls}, sites={site_calls})")


if __name__ == "__main__":
    main()
