"""Step 6: Apply the 6-dimension startup curation rubric (keep >= 18/30, log rejections)."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
WORK_DIR = ROOT / "data" / "work"

THRESHOLD = 18


def main() -> None:
    startups = json.loads((WORK_DIR / "startups_enriched.json").read_text(encoding="utf-8"))
    people = json.loads((WORK_DIR / "people_enriched.json").read_text(encoding="utf-8"))
    claims = json.loads((WORK_DIR / "claims_enriched.json").read_text(encoding="utf-8"))
    emails = json.loads((WORK_DIR / "email_candidates_verified.json").read_text(encoding="utf-8"))
    curated = json.loads((RAW_DIR / "curated_shortlist.json").read_text(encoding="utf-8"))

    kept_startups = []
    rejected = list(curated.get("rejected_examples", []))

    for st in startups:
        rubric = st.get("rubric", {})
        total = sum(int(v) for v in rubric.values())
        st["rubric_total"] = total
        st["love_score"] = round(total / 30.0, 3)
        if total >= THRESHOLD:
            kept_startups.append(st)
        else:
            rejected.append(
                {
                    "id": st["id"],
                    "name": st["name"],
                    "url": st["url"],
                    "city": st["city"],
                    "rubric": rubric,
                    "total_score": total,
                    "rejection_reason": f"Score {total}/30 (<{THRESHOLD} threshold)",
                }
            )

    kept_ids = {s["id"] for s in kept_startups}
    kept_people = [p for p in people if p["startup_id"] in kept_ids]
    kept_person_ids = {p["id"] for p in kept_people}
    kept_claims = [
        c
        for c in claims
        if (c["subject_type"] == "startup" and c["subject_id"] in kept_ids)
        or (c["subject_type"] == "person" and c["subject_id"] in kept_person_ids)
    ]
    kept_emails = [e for e in emails if e["person_id"] in kept_person_ids]

    (WORK_DIR / "startups_scored.json").write_text(json.dumps(kept_startups, indent=2), encoding="utf-8")
    (WORK_DIR / "people_scored.json").write_text(json.dumps(kept_people, indent=2), encoding="utf-8")
    (WORK_DIR / "claims_scored.json").write_text(json.dumps(kept_claims, indent=2), encoding="utf-8")
    (WORK_DIR / "emails_scored.json").write_text(json.dumps(kept_emails, indent=2), encoding="utf-8")
    (WORK_DIR / "rejected_startups.json").write_text(json.dumps(rejected, indent=2), encoding="utf-8")
    print(f"[score_startups] Kept {len(kept_startups)} startups (>=18/30), {len(kept_people)} people, rejected {len(rejected)} examples")


if __name__ == "__main__":
    main()
