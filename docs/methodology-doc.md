# Warmpath — Methodology Document

**Live App:** https://warmpath-six.vercel.app  
**GitHub Repository:** https://github.com/vinnnnay/warmpath  
**Dataset Summary:** 85 hand-verified Indian startups (from 60–100 target, `>= 18/30` rubric), 124 founders/engineering leaders, 1,716 factual claims, 5 documented rejected examples.

---

## 1. Approach

Generic cold-email tools rank people and ask an LLM to write something warm—and the usual failure mode is a confident email containing a hallucinated detail. Founders spot fabricated flattery instantly.

**Warmpath** takes a **receipts-first** approach: *no sentence may be sent unless it carries a verified receipt*.

- Every fact about the user (parsed from a PDF/DOCX CV or three onboarding answers) and every fact about a founder or startup (from our verified dataset) is stored as an explicit `Claim` with a source (`"cv"`, `"answers"`, or an observed URL) and a confidence score.
- Every sentence in a draft email is tagged with the `claim_ids[]` that justify it.
- A deterministic **grounding checker** blocks any sentence that has no valid claim ID, references a company, year, or number not found in its cited claims, or uses banned empty flattery (`"I love what you are building"`, invented mutual connections).
- In the **Review & Send** screen, hovering any sentence lights up its supporting claim chips in the **Receipts rail**, and users can edit or delete any line in one click.

**User flow:**
1. **Background (`/onboard`)**: Drop a PDF/DOCX/TXT CV + answer three India/startup questions. Live **"What Warmpath read"** chips appear side-by-side for editing, deleting, and locking.
2. **People (`/matches`)**: Filter by intent (`internship`, `full-time`, `advice`, `collab`), city, domain, and stage. Ranked list shows Warm-path score (`0–100`), top 2 true reasons + `+N` shared-ground expansion, and an email confidence dot.
3. **Profile (`/person/[id]`)**: Grouped org timeline, company snapshot with rubric breakdown, shared-ground panel, and suggested angle.
4. **Review & Send (`/draft`)**: 5-slot skeleton draft (`opener`, `bridge`, `proof`, `ask`, `signoff`) with tone & ask controls, receipts rail, keyboard review (`J`/`K`/`E`/`A`/`T`), mandatory address confirmation, and `ASSIGNMENT_MODE=true` safe self-test send / `mailto:` / copy.
5. **Tracker (`/track`)**: 7-stage Kanban (`Drafted`, `Test-sent`, `Sent`, `Replied`, `Chat booked`, `Meeting`, `Closed`), `.ics` calendar export, 5–7 day follow-up nudge drafts adding one *new* true claim, claim-token template editor, and CSV export.

---

## 2. Data sourcing

Only open, public-API, CC0/MIT, or explicitly `robots.txt`-permitted sources are used:

1. **Hand-curated Indian startup shortlist (`pipeline/curated_seed.py`)**: 65 curated Indian product startups with explicit pick reasons, public URLs, and 5 documented rejected examples.
2. **Y Combinator OSS public directory (`yc-oss.github.io/api/companies/all.json`)**: MIT-licensed public JSON mirror filtered to active India-based/India-founded companies (contributing 20 additional startups to reach 85 total).
3. **Wikidata SPARQL (`query.wikidata.org/sparql`)**: CC0 structured data endpoint queried for Indian company/founder metadata.
4. **GitHub Public REST API (`api.github.com`)**: Unauthenticated public org/repo and user queries (rate-limited and cached locally in `data/raw/`) for engineering stack and deliberate public email signals.
5. **Official company websites (`/`, `/contact`, `/.well-known/security.txt`)**: Checked only after verifying `robots.txt` via Python's `RobotFileParser` with an identified `User-Agent` and `>= 0.4s` per-host delay.

**Explicitly excluded:** Any site whose terms forbid automated scraping (job boards and professional social networks such as LinkedIn, Wellfound/AngelList, Crunchbase, Glassdoor, and Naukri) is blocklisted in `pipeline/config.py` and never fetched. Every source carries a `terms_status` record in `data/raw/sources_manifest.json`.

**Curation rubric (`docs/rubric.md`):** Each candidate is scored `0–5` on six dimensions (max 30): Founder pedigree & craft, Problem weight, Engineering culture, Traction proof, Learning slope for an intern, and Runway signal. Only companies scoring `18+/30` are kept (85 kept; 5 rejected examples published in `rejected_startups.json`).

---

## 3. Email-finding method

No paid finder or verifier APIs are used. Discovery runs as a layered, cheapest-first funnel:

1. **Published company emails**: Addresses deliberately published on the company's own site, `/contact`, or `/.well-known/security.txt` (filtering out Sentry DSNs and placeholder strings).
2. **GitHub public profile/commit emails**: Deliberate public email addresses exposed on a technical founder's GitHub profile (excluding `noreply.github.com`).
3. **Pattern inference**: Where no direct email is published, infer the company's local-part pattern (`first@`, `first.last@`, `f.last@`) from published domain addresses or default `first@domain`.

**Verification funnel (`pipeline/email_verify.py`):**
1. **Syntax check** (RFC-style regex).
2. **DNS MX lookup** via `dnspython` across 65 unique company domains (cached in `data/raw/mx_cache.json`).
3. **Catch-all & SMTP `RCPT TO` check** (optional `--smtp` flag, rate-limited, never sends a message).

**Honest result labeling:** Big mail providers (Google Workspace, Microsoft 365) tarpit or mask `RCPT TO` responses, and port 25 is disabled by default in local/sandbox runs. Rather than faking certainty, Warmpath reports four explicit statuses: `verified`, `risky`, `unknown`, and `invalid`. On the current 124-candidate bundle across 65 domains (with port-25 probing off): **10 `risky`**, **112 `unknown`**, **2 `invalid`**, and **0 `verified`**. Users must also tick a **"Confirm address"** checkbox before test-sending.

---

## 4. Matching and personalisation

**Two-stage ranking (`lib/match/scorer.ts`):**
- **Stage A (Filter):** Intent (`internship`, `full-time`, `advice`, `collab`), city, domain tags, stage, and search query.
- **Stage B (Warm-path score, 0–100):**
  - `35 * semantic_fit` (cosine similarity between user claim vector and prebuilt 384-dim `embeddings.bin` person+startup vector)
  - `+ 20 * shared_ground` (exact overlaps on college, past employer, city, or tech stack)
  - `+ 15 * skill_need_match` (user skills vs startup `tech_signals` & `hiring_signal`)
  - `+ 10 * startup_quality` (`love_score` from the curation rubric)
  - `+ 10 * reachability` (email verification status + active GitHub/site signal)
  - `+ 5 * recency_bonus` (recent founding year or Seed/Series A stage)
  - `- 5 * over_contact_penalty` (already queued in user's tracker, or CEO of a late-stage/public company for an internship ask)

For every card, the UI renders the **top 2 contributing reasons** derived directly from those score components, plus an anti-spam `"Also consider: <co-founder>"` link so outreach spreads across co-founders.

**Drafting (`lib/draft/drafter.ts`):**
Emails are built from 5 deterministic slots (`opener`, `bridge`, `proof`, `ask`, `signoff`) under a 110-word target. Tone (`formal`, `balanced`, `casual`) swaps phrasing skeletons without altering facts, and `checkDraftGrounding` verifies every sentence against its cited `claim_ids[]`.

---

## 5. Tools and AI used

- **Browser-side execution (zero API keys, zero inference bill):** CV parsing uses `pdfjs-dist` (PDF) and `mammoth` (DOCX) directly in the browser, paired with deterministic rule/regex claim extraction and deterministic 384-dim feature embeddings (`lib/match/embed.ts`) aligned bit-for-bit with `pipeline/export_bundle.py`. Drafts default to the deterministic slot-skeleton path so weak devices or WebGPU-less browsers work reliably in Incognito.
- **AI coding tools used during build:** Used AI coding assistance for Next.js/Tailwind boilerplate, pipeline scaffolding, and UI components, while designing and unit-testing the grounding checker, Warm-path scorer, email funnel, and `ASSIGNMENT_MODE=true` safety guard directly with Vitest (`14/14` passing) and Python `unittest` (`5/5` passing).

---

## 6. Tech stack and architecture

- **Frontend:** Next.js 15 (`output: "export"`, 132 statically pre-rendered pages including all 124 `/person/[id]` routes), TypeScript, Tailwind CSS v4.
- **State & Privacy:** Zustand + IndexedDB via Dexie (`lib/store/db.ts`). User CVs, extracted claims, drafts, and Kanban tracker records never leave the browser.
- **Offline Data Pipeline:** Python (`requests`, `beautifulsoup4`, `dnspython`) running `collect -> normalise -> enrich -> email_candidates -> email_verify -> score_startups -> export_bundle`.
- **Static Bundle:** `startups.json`, `people.json`, `claims.json`, `email_candidates.json`, `rejected_startups.json`, `bundle_meta.json`, and `embeddings.bin` served statically from `/data/`.
- **Safe Test-Send:** `ASSIGNMENT_MODE=true` enforced in `lib/safety.ts` and `scripts/test-send-server.mjs` (Nodemailer + Ethereal/Mailpit) so non-self recipients are blocked with HTTP 403 / UI block.
- **Hosting:** Vercel free tier (static export).

---

## 7. Costs

- **Current run cost:** **\$0**. Everything runs on free static hosting (Vercel) and client-side browser compute; data enrichment uses free public endpoints and free DNS resolvers.
- **Per-1,000 founders comparison (Free pipeline vs Commercial verifiers):**
  - **Free pipeline (this repo):** ~\$0 compute (free resolvers / local Python), trading lower SMTP coverage and ~10% manual spot-checking time for zero cash spend.
  - **Commercial verifier benchmarks (checked pricing):** NeverBounce starts at **\$8.00 per 1,000 emails** (pay-as-you-go up to 10k, dropping to \$3–\$5/1k at higher volumes); ZeroBounce starts at **\$19.50 per 1,000 emails** on its entry 2,000-credit pay-as-you-go pack (or **\$9.90/1,000** on its 10k/mo subscription); Hunter.io works out to roughly **\$8.50–\$12.25 per 1,000 verifications** on subscription bundles (or **~\$11.00/1,000** on its bulk API platform).
- **At scale:** Moving past a few thousand startups requires managed **Postgres + pgvector** (replacing the static bundle), a rate-limited background verification queue using a commercial verifier API for catch-all/tarpit handling, optional hosted LLM inference for richer slot rewriting, and a warmed sending domain with suppression/opt-out lists.

---

## 8. Limitations and trade-offs

- **Static dataset size:** A static JSON + `embeddings.bin` bundle scales cleanly to hundreds/a few thousand founders, after which Postgres + pgvector and server-side filtering are needed.
- **SMTP verification coverage:** Outbound port 25 is blocked on most consumer networks and tarpitted by Google Workspace / Microsoft 365, leaving pattern-inferred addresses honestly marked `unknown` rather than `verified`.
- **Template-first drafting:** Choosing deterministic slot skeletons over an always-on cloud LLM guarantees zero hallucinations and \$0 cost, at the trade-off of slightly more structured prose.
- **CV parsing variance:** Complex multi-column PDFs can miss lines; Warmpath mitigates this via editable **"What Warmpath read"** chips before matching begins.
- **Freshness:** Every claim carries an `observed_at` timestamp so stale data is visible in the profile view.

---

## 9. Beyond the product

- **Receipts as a trust standard:** Making sentence-level claim provenance (`claim_ids[]`) an inspectable UI primitive turns cold outreach from spam into verifiable research.
- **Micro-proof mode (implemented as an ask type):** Attaching a small teardown or PR to the first email flips the dynamic from asking to giving first.
- **Two-sided Proofr loop:** The exact same `Claim` graph and Warm-path scorer can run in reverse—letting Indian startups post a hiring need and discover candidates with verified proof-of-work receipts.
- **Outcome learning & ethics:** Anonymous reply/no-reply signals can calibrate the `MATCH_WEIGHTS` config over time, paired with daily outreach caps, suppression lists, and one-click founder opt-outs so reply quality—not send volume—remains the north-star metric.

---

## Submission Note & About You

- **Counts:** 85 startups (`>= 18/30` rubric; 65 hand-curated + 20 India YC OSS), 124 founders/leaders, 1,716 claims, 5 documented rejections, and 124 email candidates across 65 domains (`10 risky`, `112 unknown`, `2 invalid`).
- **Hours spent:** **5 hours** (covering reference product teardown, data sourcing & verification pipeline, core matching/grounding engine + tests, UI implementation, deployment, and documentation).
