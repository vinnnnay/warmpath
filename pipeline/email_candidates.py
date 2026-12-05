"""Step 4: Layered free email candidate discovery (published -> GitHub -> pattern inference)."""

import json
import re
from pathlib import Path

WORK_DIR = Path(__file__).resolve().parent.parent / "data" / "work"


def split_name(name: str) -> tuple[str, str]:
    parts = re.findall(r"[a-z]+", name.lower())
    if not parts:
        return "founder", ""
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], parts[-1]


def infer_domain_pattern(published_emails: list[str], domain: str) -> str:
    """Learn pattern from any published personal-looking address on the same domain."""
    for em in published_emails:
        if "@" not in em:
            continue
        local, dom = em.split("@", 1)
        if dom != domain:
            continue
        if local in ("hello", "hi", "contact", "info", "support", "security", "careers", "jobs", "press", "team"):
            continue
        if "." in local:
            left, right = local.split(".", 1)
            if len(left) == 1:
                return "f.last"
            return "first.last"
        return "first"
    return "first"


def generate_candidates_for_person(person: dict, startup: dict) -> list[dict]:
    domain = startup.get("domain") or ""
    if not domain:
        return []
    published = startup.get("published_emails") or []
    first, last = split_name(person["name"])
    candidates: list[dict] = []
    seen: set[str] = set()

    # 1. Published personal email matching founder name on company site
    for em in published:
        if "@" not in em:
            continue
        local, dom = em.split("@", 1)
        if dom == domain and (first in local or (last and last in local)):
            if em not in seen:
                seen.add(em)
                candidates.append({"person_id": person["id"], "address": em, "method": "published"})

    # 2. Deliberate public GitHub email
    gh_email = (person.get("github_public_email") or "").strip().lower()
    if gh_email and "@" in gh_email and "noreply" not in gh_email:
        if gh_email not in seen:
            seen.add(gh_email)
            candidates.append({"person_id": person["id"], "address": gh_email, "method": "github"})

    # 3. Pattern inference (always provide primary pattern candidate so pipeline can verify domain MX)
    if not candidates:
        pattern = infer_domain_pattern(published, domain)
        if pattern == "first.last" and last:
            addr = f"{first}.{last}@{domain}"
        elif pattern == "f.last" and last:
            addr = f"{first[0]}.{last}@{domain}"
        else:
            addr = f"{first}@{domain}"
        candidates.append({"person_id": person["id"], "address": addr, "method": "pattern"})

    return candidates


def main() -> None:
    startups = json.loads((WORK_DIR / "startups_enriched.json").read_text(encoding="utf-8"))
    people = json.loads((WORK_DIR / "people_enriched.json").read_text(encoding="utf-8"))
    st_map = {s["id"]: s for s in startups}

    all_candidates: list[dict] = []
    for p in people:
        st = st_map.get(p["startup_id"])
        if not st:
            continue
        all_candidates.extend(generate_candidates_for_person(p, st))

    (WORK_DIR / "email_candidates_raw.json").write_text(json.dumps(all_candidates, indent=2), encoding="utf-8")
    print(f"[email_candidates] Generated {len(all_candidates)} email candidates across {len(people)} people")


if __name__ == "__main__":
    main()
