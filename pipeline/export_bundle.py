"""Step 7: Export static data bundle (JSON + Float32 embeddings.bin) to data/build/ and public/data/."""

import hashlib
import json
import math
import re
import shutil
import struct
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK_DIR = ROOT / "data" / "work"
BUILD_DIR = ROOT / "data" / "build"
PUBLIC_DATA_DIR = ROOT / "public" / "data"

BUILD_DIR.mkdir(parents=True, exist_ok=True)
PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)

EMBED_DIM = 384

# Domain & tech synonym expansion shared identically with browser lib/match/embed.ts
SYNONYMS = {
    "ts": ["typescript", "javascript"],
    "typescript": ["javascript", "ts", "frontend", "react", "nextjs"],
    "js": ["javascript", "typescript"],
    "react": ["frontend", "nextjs", "typescript", "ui"],
    "nextjs": ["react", "typescript", "frontend"],
    "python": ["fastapi", "django", "ml", "ai", "backend"],
    "go": ["golang", "backend", "infra", "distributed"],
    "rust": ["systems", "infra", "performance"],
    "ai": ["llm", "ml", "agents", "pytorch", "genai"],
    "llm": ["ai", "agents", "genai", "nlp"],
    "devtools": ["developer", "api", "sdk", "open-source", "infra"],
    "fintech": ["payments", "banking", "upi", "credit", "insurtech"],
    "healthtech": ["healthcare", "diagnostics", "clinical", "medical"],
    "deeptech": ["space", "hardware", "robotics", "embedded"],
    "saas": ["b2b", "enterprise", "workflow"],
    "bangalore": ["bengaluru"],
    "bengaluru": ["bangalore"],
    "gurgaon": ["gurugram", "ncr", "delhi"],
    "gurugram": ["gurgaon", "ncr", "delhi"],
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def fnv1a_32(text: str, seed: int = 0x811C9DC5) -> int:
    h = seed & 0xFFFFFFFF
    for ch in text:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def stable_hash_bucket(token: str) -> tuple[int, float]:
    h1 = fnv1a_32(token, 0x811C9DC5)
    h2 = fnv1a_32(token, 0x9E3779B9)
    sign = 1.0 if (h2 & 1) == 0 else -1.0
    return h1 % EMBED_DIM, sign


def embed_text(text: str) -> list[float]:
    """Deterministic 384-dim L2-normalized semantic projection matching browser embed.ts."""
    vec = [0.0] * EMBED_DIM
    tokens = re.findall(r"[a-z0-9+#.-]{2,}", text.lower())
    expanded: list[tuple[str, float]] = []
    for tok in tokens:
        expanded.append((tok, 1.0))
        for syn in SYNONYMS.get(tok, []):
            expanded.append((syn, 0.45))
        # Character 3-grams for partial/morphological overlap
        if len(tok) >= 4:
            for i in range(len(tok) - 2):
                expanded.append((f"3g:{tok[i:i+3]}", 0.2))

    for tok, weight in expanded:
        idx, sign = stable_hash_bucket(tok)
        vec[idx] += sign * weight

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [v / norm for v in vec]
    return vec


def main() -> None:
    startups = json.loads((WORK_DIR / "startups_scored.json").read_text(encoding="utf-8"))
    people = json.loads((WORK_DIR / "people_scored.json").read_text(encoding="utf-8"))
    claims = json.loads((WORK_DIR / "claims_scored.json").read_text(encoding="utf-8"))
    emails = json.loads((WORK_DIR / "emails_scored.json").read_text(encoding="utf-8"))
    rejected = json.loads((WORK_DIR / "rejected_startups.json").read_text(encoding="utf-8"))

    st_map = {s["id"]: s for s in startups}
    claims_by_subject: dict[str, list[dict]] = {}
    for c in claims:
        claims_by_subject.setdefault(f"{c['subject_type']}:{c['subject_id']}", []).append(c)

    # Build embedding matrix for every person (combining person + startup claims)
    embedding_index: dict[str, int] = {}
    packed_floats = bytearray()

    for idx, person in enumerate(people):
        st = st_map.get(person["startup_id"], {})
        p_claims = claims_by_subject.get(f"person:{person['id']}", [])
        s_claims = claims_by_subject.get(f"startup:{person['startup_id']}", [])
        text_parts = [
            person.get("name", ""),
            person.get("role", ""),
            person.get("bio_short", ""),
            st.get("name", ""),
            st.get("city", ""),
            st.get("what_they_do", ""),
            " ".join(st.get("domain_tags", [])),
            " ".join(st.get("tech_signals", [])),
            " ".join(c["value"] for c in p_claims),
            " ".join(c["value"] for c in s_claims),
        ]
        vec = embed_text(" ".join(text_parts))
        embedding_index[person["id"]] = idx
        packed_floats.extend(struct.pack(f"<{EMBED_DIM}f", *vec))

    email_counts = {"verified": 0, "risky": 0, "unknown": 0, "invalid": 0}
    for e in emails:
        email_counts[e["status"]] = email_counts.get(e["status"], 0) + 1

    meta = {
        "generated_at": utc_now_iso(),
        "counts": {
            "startups": len(startups),
            "people": len(people),
            "claims": len(claims),
            "email_candidates": len(emails),
            "rejected_examples": len(rejected),
            "email_status": email_counts,
        },
        "embedding_dim": EMBED_DIM,
        "embedding_index": embedding_index,
    }

    (BUILD_DIR / "startups.json").write_text(json.dumps(startups, indent=2), encoding="utf-8")
    (BUILD_DIR / "people.json").write_text(json.dumps(people, indent=2), encoding="utf-8")
    (BUILD_DIR / "claims.json").write_text(json.dumps(claims, indent=2), encoding="utf-8")
    (BUILD_DIR / "email_candidates.json").write_text(json.dumps(emails, indent=2), encoding="utf-8")
    (BUILD_DIR / "rejected_startups.json").write_text(json.dumps(rejected, indent=2), encoding="utf-8")
    (BUILD_DIR / "bundle_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    (BUILD_DIR / "embeddings.bin").write_bytes(bytes(packed_floats))

    # Mirror to public/data/ for Next.js static export
    for fname in (
        "startups.json",
        "people.json",
        "claims.json",
        "email_candidates.json",
        "rejected_startups.json",
        "bundle_meta.json",
        "embeddings.bin",
    ):
        shutil.copy2(BUILD_DIR / fname, PUBLIC_DATA_DIR / fname)

    print(
        f"[export_bundle] Exported {len(startups)} startups, {len(people)} people, "
        f"{len(claims)} claims, {len(emails)} emails, {len(packed_floats)}B embeddings.bin"
    )


if __name__ == "__main__":
    main()
