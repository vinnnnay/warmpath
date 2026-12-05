# Warmpath Startup Curation Rubric ("Startups I Would Want to Work At")

Every candidate Indian startup is scored **0 to 5** on six dimensions (maximum **30**). Companies scoring **18+ out of 30** are retained in the static dataset bundle.

| Dimension | 0 | 3 | 5 |
|---|---|---|---|
| 1. Founder pedigree & craft | No prior shipping history found | Built/shipped credible product or technical projects | Repeat founder, notable open-source/engineering track record, or deep domain craft |
| 2. Problem weight | Vitamin / vague positioning | Clear B2B or consumer pain | Acute, high-frequency pain with a clear India-specific wedge |
| 3. Engineering culture | No public technical footprint | Active GitHub org or technical product posts | Rich engineering blog, meaningful OSS repos, or deep product teardowns |
| 4. Traction proof | Pre-launch / unverified claims | Early customers or seed backing | Clear users, enterprise logos, revenue signals, or top-tier backing |
| 5. Learning slope for an intern | Large bureaucracy (>500 staff) with little founder access | Mid-sized growth team (50–200) | Small, high-velocity team (<80) with direct founder mentorship & ownership |
| 6. Runway signal | Inactive site / stale since 2023 | Stable operations | Fresh funding, active hiring, or profitable unit economics |

## Rejected Examples (Taste Filter)

Companies below 18/30 or violating sourcing/fit criteria are excluded and logged in `data/build/rejected_startups.json` with explicit reasons:
- Outsourced dev-shops / agencies masquerading as product startups (fails Problem weight & Learning slope).
- Dormant startups with expired SSL or zero updates in 24+ months (fails Runway signal).
- Large conglomerates / >2,000-person late-stage firms where cold-emailing a founder yields low intern ownership (fails Learning slope).
- Sites disallowing automated reads in `robots.txt` for enrichment (skipped automatically; never scraped against terms).
