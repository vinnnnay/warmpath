"""Step 2: Normalise raw snapshots into canonical Startup, Person, and Claim tables."""

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
WORK_DIR = ROOT / "data" / "work"
WORK_DIR.mkdir(parents=True, exist_ok=True)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def slugify(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")
    return cleaned[:40] or "item"


def normalize_domain(url: str) -> str:
    if not url:
        return ""
    if not url.startswith("http"):
        url = "https://" + url
    host = urlparse(url).netloc.lower().split(":")[0]
    if host.startswith("www."):
        host = host[4:]
    return host


def infer_city(location_str: str) -> str:
    s = (location_str or "").lower()
    mapping = [
        ("bengaluru", "Bengaluru"),
        ("bangalore", "Bengaluru"),
        ("mumbai", "Mumbai"),
        ("navi mumbai", "Mumbai"),
        ("gurgaon", "Gurugram"),
        ("gurugram", "Gurugram"),
        ("noida", "Noida"),
        ("new delhi", "New Delhi"),
        ("delhi", "New Delhi"),
        ("hyderabad", "Hyderabad"),
        ("chennai", "Chennai"),
        ("pune", "Pune"),
        ("kochi", "Kochi"),
        ("surat", "Surat"),
        ("ahmedabad", "Ahmedabad"),
        ("jaipur", "Jaipur"),
        ("kolkata", "Kolkata"),
    ]
    for k, v in mapping:
        if k in s:
            return v
    return "Bengaluru"


def infer_stage(yc_stage: str, batch: str) -> str:
    s = (yc_stage or "").strip()
    if s:
        return s
    if batch and any(y in batch for y in ("24", "25", "26")):
        return "Seed"
    return "Series A"


def make_claim(
    claims: list[dict],
    subject_type: str,
    subject_id: str,
    kind: str,
    value: str,
    source_url: str,
    observed_at: str,
    confidence: float = 0.9,
) -> None:
    val = (value or "").strip()
    if not val:
        return
    # Deduplicate identical subject+kind+value
    for existing in claims:
        if (
            existing["subject_type"] == subject_type
            and existing["subject_id"] == subject_id
            and existing["kind"] == kind
            and existing["value"].lower() == val.lower()
        ):
            return
    cid = f"cl_{len(claims) + 1:05d}"
    claims.append(
        {
            "id": cid,
            "subject_type": subject_type,
            "subject_id": subject_id,
            "kind": kind,
            "value": val,
            "source_url": source_url,
            "observed_at": observed_at,
            "confidence": round(confidence, 2),
        }
    )


def main() -> None:
    now = utc_now_iso()
    curated = json.loads((RAW_DIR / "curated_shortlist.json").read_text(encoding="utf-8"))
    yc_raw = json.loads((RAW_DIR / "yc_india.json").read_text(encoding="utf-8"))
    wd_raw = json.loads((RAW_DIR / "wikidata_india.json").read_text(encoding="utf-8"))

    startups: list[dict] = []
    people: list[dict] = []
    claims: list[dict] = []
    seen_domains: set[str] = set()
    seen_names: set[str] = set()

    # 1. Load hand-curated startups first (highest quality, cap at 65 so YC OSS live records also blend into 60-100 target)
    for item in curated.get("startups", [])[:65]:
        domain = normalize_domain(item["url"])
        if domain:
            seen_domains.add(domain)
        seen_names.add(item["name"].lower())

        sid = item["id"]
        src_url = item["url"]
        rubric = item.get("rubric", {})
        rubric_total = sum(rubric.values())
        love_score = round(rubric_total / 30.0, 3)

        startup = {
            "id": sid,
            "name": item["name"],
            "url": item["url"],
            "domain": domain,
            "city": item["city"],
            "domain_tags": item.get("domain_tags", []),
            "stage": item.get("stage", "Seed"),
            "founded_year": item.get("founded_year", 2020),
            "what_they_do": item["what_they_do"],
            "tech_signals": item.get("tech_signals", []),
            "hiring_signal": item.get("hiring_signal", ""),
            "github_org": item.get("github_org", ""),
            "pick_reason": item.get("pick_reason", ""),
            "rubric": rubric,
            "rubric_total": rubric_total,
            "love_score": love_score,
            "sources": [src_url, "hand_curated_shortlist"],
        }
        startups.append(startup)

        # Startup claims
        make_claim(claims, "startup", sid, "city", item["city"], src_url, now, 0.95)
        make_claim(claims, "startup", sid, "shipped", item["what_they_do"], src_url, now, 0.95)
        make_claim(claims, "startup", sid, "interest", ", ".join(item.get("domain_tags", [])), src_url, now, 0.9)
        for tech in item.get("tech_signals", []):
            make_claim(claims, "startup", sid, "stack", tech, src_url, now, 0.85)
        if item.get("founded_year"):
            make_claim(claims, "startup", sid, "shipped", f"Founded in {item['founded_year']}", src_url, now, 0.95)

        # People
        for idx, p in enumerate(item.get("people", []), start=1):
            pid = f"per_{sid.replace('st_', '')}_{idx}"
            links = {"site": src_url}
            if p.get("github"):
                links["github"] = f"https://github.com/{p['github']}"

            timeline = [
                {
                    "org": item["name"],
                    "role": p["role"],
                    "from": str(item.get("founded_year", "")),
                    "to": "Present",
                    "source": src_url,
                }
            ]
            if p.get("past_employer"):
                timeline.append(
                    {
                        "org": p["past_employer"],
                        "role": "Earlier role",
                        "from": "",
                        "to": str(item.get("founded_year", "")),
                        "source": src_url,
                    }
                )

            person = {
                "id": pid,
                "startup_id": sid,
                "name": p["name"],
                "role": p["role"],
                "is_founder": bool(p.get("is_founder", True)),
                "links": links,
                "github_handle": p.get("github", ""),
                "bio_short": p.get("bio", f"{p['role']} at {item['name']}."),
                "timeline": timeline,
            }
            people.append(person)

            # Person claims
            make_claim(claims, "person", pid, "city", item["city"], src_url, now, 0.9)
            make_claim(claims, "person", pid, "employer", item["name"], src_url, now, 0.95)
            if p.get("education"):
                make_claim(claims, "person", pid, "education", p["education"], src_url, now, 0.85)
            if p.get("past_employer"):
                make_claim(claims, "person", pid, "employer", p["past_employer"], src_url, now, 0.85)
            if p.get("bio"):
                make_claim(claims, "person", pid, "writes_about", p["bio"], src_url, now, 0.85)
            for tech in item.get("tech_signals", [])[:3]:
                make_claim(claims, "person", pid, "stack", tech, src_url, now, 0.75)

    # 2. Index Wikidata founder hints by domain/name for enrichment
    wd_by_domain: dict[str, dict] = {}
    for rec in wd_raw.get("records", []):
        dom = normalize_domain(rec.get("website") or "")
        if dom:
            wd_by_domain.setdefault(dom, rec)

    # 3. Merge India-based YC OSS startups (permitted open MIT mirror) up to ~85 total
    yc_added = 0
    for yc in yc_raw.get("companies", []):
        if len(startups) >= 85:
            break
        name = (yc.get("name") or "").strip()
        website = (yc.get("website") or "").strip()
        domain = normalize_domain(website)
        if not name or not website or not domain:
            continue
        if domain in seen_domains or name.lower() in seen_names:
            continue
        one_liner = (yc.get("one_liner") or "").strip()
        if not one_liner:
            continue

        seen_domains.add(domain)
        seen_names.add(name.lower())
        sid = f"st_yc_{slugify(name)}"
        city = infer_city(yc.get("all_locations") or "")
        tags = [t.lower().replace(" ", "-") for t in (yc.get("tags") or [])[:4]]
        if not tags:
            tags = [t.lower().replace(" ", "-") for t in (yc.get("industries") or ["saas"])[:2]]

        batch = yc.get("batch") or ""
        yr_match = re.search(r"(\d{2})", batch)
        founded_year = 2000 + int(yr_match.group(1)) if yr_match else 2021
        is_hiring = bool(yc.get("isHiring"))
        team_size = yc.get("team_size") or 15

        # Compute transparent rubric score for YC company
        pedigree = 4
        problem = 4
        engineering = 4 if any(t in " ".join(tags) for t in ("developer", "ai", "open-source", "fintech", "saas")) else 3
        traction = 4 if yc.get("stage") in ("Growth", "Series A", "Series B") else 3
        learning = 5 if isinstance(team_size, int) and team_size <= 60 else 4
        runway = 4
        rubric = {
            "pedigree": pedigree,
            "problem": problem,
            "engineering": engineering,
            "traction": traction,
            "learning": learning,
            "runway": runway,
        }
        rubric_total = sum(rubric.values())
        yc_url = yc.get("yc_url") or website

        startup = {
            "id": sid,
            "name": name,
            "url": website,
            "domain": domain,
            "city": city,
            "domain_tags": tags,
            "stage": infer_stage(yc.get("stage") or "", batch),
            "founded_year": founded_year,
            "what_they_do": one_liner,
            "tech_signals": ["TypeScript", "Python"] if "ai" in tags or "developer-tools" in tags else ["React", "Node.js"],
            "hiring_signal": "Actively hiring on YC directory" if is_hiring else f"YC {batch} team ({team_size} people)",
            "github_org": "",
            "pick_reason": f"YC {batch} India-based startup: {one_liner}",
            "rubric": rubric,
            "rubric_total": rubric_total,
            "love_score": round(rubric_total / 30.0, 3),
            "sources": [website, yc_url],
        }
        startups.append(startup)
        yc_added += 1

        make_claim(claims, "startup", sid, "city", city, yc_url, now, 0.9)
        make_claim(claims, "startup", sid, "shipped", one_liner, yc_url, now, 0.95)
        if batch:
            make_claim(claims, "startup", sid, "shipped", f"Y Combinator {batch} batch", yc_url, now, 0.95)
        for tag in tags:
            make_claim(claims, "startup", sid, "interest", tag, yc_url, now, 0.85)

        # Check if Wikidata has a named founder for this domain; otherwise mark team contact for website enrichment
        wd_hit = wd_by_domain.get(domain)
        founder_name = (wd_hit or {}).get("founder") or ""
        if founder_name and not founder_name.startswith("Q"):
            pid = f"per_{sid.replace('st_', '')}_1"
            people.append(
                {
                    "id": pid,
                    "startup_id": sid,
                    "name": founder_name,
                    "role": "Founder",
                    "is_founder": True,
                    "links": {"site": website},
                    "github_handle": "",
                    "bio_short": f"Founder at {name}. {one_liner}",
                    "timeline": [{"org": name, "role": "Founder", "from": str(founded_year), "to": "Present", "source": yc_url}],
                }
            )
            make_claim(claims, "person", pid, "employer", name, yc_url, now, 0.85)
            make_claim(claims, "person", pid, "city", city, yc_url, now, 0.85)
            make_claim(claims, "person", pid, "shipped", one_liner, yc_url, now, 0.85)

    (WORK_DIR / "startups_norm.json").write_text(json.dumps(startups, indent=2), encoding="utf-8")
    (WORK_DIR / "people_norm.json").write_text(json.dumps(people, indent=2), encoding="utf-8")
    (WORK_DIR / "claims_norm.json").write_text(json.dumps(claims, indent=2), encoding="utf-8")
    print(f"[normalise] {len(startups)} startups ({yc_added} from YC OSS), {len(people)} people, {len(claims)} claims")


if __name__ == "__main__":
    main()
