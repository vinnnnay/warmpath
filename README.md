# Warmpath

A **receipts-first** cold-email tool for people who want to work at Indian startups. Built for the Proofr Founding Full-Stack Intern assignment.

No sentence may be sent unless it carries a receipt (`claim_id`), and every named entity, company, year, and number in a draft is verified deterministically against the underlying claims before sending.

## Core Principles

- **Receipts-first drafting**: Every fact about the candidate (`cv` or answers) and every fact about a founder/startup is stored as a `Claim` with a source and confidence. Hovering a sentence highlights the exact claim chips that justify it.
- **Warm-path score (0–100)**: Explainable weighted score (`semantic_fit`, `shared_ground`, `skill_need_match`, `startup_quality`, `reachability`, `recency_bonus`, minus `over_contact_penalty`) that always prints the top two contributing reasons.
- **Free & private**: CV parsing (`pdf.js` / `mammoth.js`), claim storage (IndexedDB via Dexie), matching, drafting, and grounding run in the user's browser.
- **Assignment safety**: `ASSIGNMENT_MODE=true` blocks any recipient other than the user's own `TEST_USER_EMAIL`. Real founders are never emailed.

## Repository Layout

- `app/` — Next.js static-export routes (`/`, `/onboard`, `/matches`, `/person/[id]`, `/draft`, `/track`)
- `lib/` — Core client modules:
  - `extract/` — PDF/DOCX parsing + rule/regex claim extraction
  - `match/` — Filter, Warm-path scorer, and top-2 explanation generator
  - `draft/` — Skeletons, tone variants, template slot-filler, and deterministic grounding checker
  - `store/` — Dexie IndexedDB layer + Zustand state
- `pipeline/` — Python offline data pipeline (`collect.py`, `normalise.py`, `enrich.py`, `email_candidates.py`, `email_verify.py`, `score_startups.py`, `export_bundle.py`)
- `data/` — Raw snapshots with terms status (`data/raw/`) and static bundle (`data/build/` + `public/data/`)
- `tests/` — Vitest unit & snapshot tests for grounding checker, scorer, drafter, and safety checks
- `docs/` — Curation rubric (`rubric.md`) and methodology notes (`methodology-notes.md`)

## Environment Variables (Names Only)

Copy `.env.example` to `.env.local` if running the local test-send bridge. Never commit `.env` or secrets.

- `ASSIGNMENT_MODE` / `NEXT_PUBLIC_ASSIGNMENT_MODE` (`true` by default)
- `TEST_USER_EMAIL` / `NEXT_PUBLIC_USER_TEST_EMAIL`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- `NEXT_PUBLIC_TEST_SEND_ENDPOINT`

## Setup & Commands

```bash
# 1. Install JS dependencies
npm install

# 2. Rebuild static startup/founder bundle (Python 3.10+)
pip install -r pipeline/requirements.txt
python pipeline/run_all.py

# 3. Run unit & snapshot tests
npm test

# 4. Run secret scan
npm run secret-scan

# 5. Build static export (outputs to ./out)
npm run build

# 6. Optional local Ethereal/Mailpit test-send bridge
npm run test-send:server
```
