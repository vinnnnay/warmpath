# Warmpath Methodology Notes

This file tracks architecture decisions, sourcing terms compliance, exact dataset counts (85 startups, 124 people, 1,716 claims, 5 rejected examples), hours spent (**5 hours**), and the nine required headings for the Methodology Google Doc (full draft in `docs/methodology-doc.md`):

1. **Approach** — Receipts-first cold emailing: every sentence carries claim IDs; deterministic grounding checker blocks ungrounded lines.
2. **Data sourcing** — Strictly permitted public sources (Wikidata SPARQL CC0, YC OSS public directory, GitHub unauthenticated public API, founder blogs, `robots.txt`-checked company pages). No sites that forbid scraping.
3. **Email-finding method** — Layered free funnel: published site/contact/security.txt -> deliberate public GitHub commit/profile emails -> pattern inference -> syntax + DNS MX + catch-all probe + rate-limited SMTP check (4-level status: `verified | risky | unknown | invalid`).
4. **Matching and personalisation** — Two-stage: Stage A cheap filter + Stage B Warm-path score (0–100) with top-2 explainable reasons, anti-spam founder cap, and 4–5 slot skeleton drafting.
5. **Tools and AI used** — Browser-local rule/regex + optional WebGPU LLM slot rewriting with deterministic template fallback; zero server inference cost.
6. **Tech stack and architecture** — Next.js static export + TypeScript + Tailwind + Zustand + IndexedDB (Dexie) + Vitest + Python offline pipeline.
7. **Costs** — Zero runtime cost on free static hosting; honest scale breakdown (hosted inference, Postgres + pgvector, commercial email verifier, warm-up domain).
8. **Limitations and trade-offs** — Weak devices fall back to templates; big email providers tarpit SMTP probes; small curated dataset; `observed_at` freshness timestamps.
9. **Beyond the product** — Receipts as a trust layer, micro-proof mode, founder-side Proofr view, warm intros graph, outcome learning, Postgres + pgvector scale plan, ethics north star.
