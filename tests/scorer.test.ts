import { describe, expect, it } from "vitest";
import { scoreAndRankMatches } from "@/lib/match/scorer";
import type { Claim, EmailCandidate, Person, Startup } from "@/lib/types";

const STARTUPS: Startup[] = [
  {
    id: "st_devtools",
    name: "SigNoz",
    url: "https://signoz.io",
    domain: "signoz.io",
    city: "Bengaluru",
    domain_tags: ["devtools", "observability", "open-source"],
    stage: "Series A",
    founded_year: 2021,
    what_they_do: "OpenTelemetry observability platform on ClickHouse.",
    tech_signals: ["TypeScript", "React", "Go", "ClickHouse"],
    hiring_signal: "Hiring TypeScript and backend interns",
    love_score: 0.9,
    rubric_total: 27,
    sources: ["https://signoz.io"],
  },
  {
    id: "st_fintech",
    name: "QurePay",
    url: "https://qurepay.in",
    domain: "qurepay.in",
    city: "Mumbai",
    domain_tags: ["fintech", "payments", "api"],
    stage: "Seed",
    founded_year: 2022,
    what_they_do: "High-throughput UPI and payout ledger infrastructure.",
    tech_signals: ["Go", "PostgreSQL", "Kafka"],
    hiring_signal: "Hiring Mumbai Go backend engineers",
    love_score: 0.83,
    rubric_total: 25,
    sources: ["https://qurepay.in"],
  },
  {
    id: "st_space",
    name: "Agnikul Cosmos",
    url: "https://agnikul.in",
    domain: "agnikul.in",
    city: "Chennai",
    domain_tags: ["deeptech", "space", "hardware"],
    stage: "Series B",
    founded_year: 2017,
    what_they_do: "3D-printed orbital launch vehicles from IIT Madras.",
    tech_signals: ["C++", "Python", "Embedded"],
    hiring_signal: "Hiring avionics C++ engineers",
    love_score: 0.87,
    rubric_total: 26,
    sources: ["https://agnikul.in"],
  },
];

const PEOPLE: Person[] = [
  {
    id: "per_dev",
    startup_id: "st_devtools",
    name: "Pranay Prateek",
    role: "Co-founder & CEO",
    is_founder: true,
    links: { github: "https://github.com/pranay01" },
    github_handle: "pranay01",
    bio_short: "Co-founder at SigNoz.",
    timeline: [],
  },
  {
    id: "per_dev_2",
    startup_id: "st_devtools",
    name: "Ankit Nayan",
    role: "Co-founder & CTO",
    is_founder: true,
    links: { github: "https://github.com/ankitnayan" },
    github_handle: "ankitnayan",
    bio_short: "Co-founder & CTO at SigNoz.",
    timeline: [],
  },
  {
    id: "per_fin",
    startup_id: "st_fintech",
    name: "Rohan Mehta",
    role: "Co-founder & CTO",
    is_founder: true,
    links: { github: "https://github.com/rohan" },
    github_handle: "rohan",
    bio_short: "Payments infra founder in Mumbai.",
    timeline: [],
  },
  {
    id: "per_spa",
    startup_id: "st_space",
    name: "Srinath Ravichandran",
    role: "Co-founder & CEO",
    is_founder: true,
    links: { site: "https://agnikul.in" },
    bio_short: "Founder at Agnikul Cosmos.",
    timeline: [],
  },
];

const CLAIMS: Claim[] = [
  { id: "c1", subject_type: "person", subject_id: "per_dev", kind: "education", value: "IIT Madras", source_url: "https://signoz.io", observed_at: "2026-12-05", confidence: 0.9 },
  { id: "c2", subject_type: "startup", subject_id: "st_devtools", kind: "stack", value: "TypeScript", source_url: "https://signoz.io", observed_at: "2026-12-05", confidence: 0.9 },
  { id: "c3", subject_type: "startup", subject_id: "st_devtools", kind: "city", value: "Bengaluru", source_url: "https://signoz.io", observed_at: "2026-12-05", confidence: 0.9 },

  { id: "c4", subject_type: "person", subject_id: "per_fin", kind: "city", value: "Mumbai", source_url: "https://qurepay.in", observed_at: "2026-12-05", confidence: 0.9 },
  { id: "c5", subject_type: "person", subject_id: "per_fin", kind: "education", value: "IIT Bombay", source_url: "https://qurepay.in", observed_at: "2026-12-05", confidence: 0.9 },
  { id: "c6", subject_type: "startup", subject_id: "st_fintech", kind: "stack", value: "Go", source_url: "https://qurepay.in", observed_at: "2026-12-05", confidence: 0.9 },

  { id: "c7", subject_type: "person", subject_id: "per_spa", kind: "city", value: "Chennai", source_url: "https://agnikul.in", observed_at: "2026-12-05", confidence: 0.9 },
  { id: "c8", subject_type: "startup", subject_id: "st_space", kind: "stack", value: "C++", source_url: "https://agnikul.in", observed_at: "2026-12-05", confidence: 0.9 },
];

const EMAILS: EmailCandidate[] = [
  { person_id: "per_dev", address: "pranay@signoz.io", method: "published", checks: { syntax: true, mx: true, smtp: true, catchall: false }, status: "verified", verified_at: "2026-12-05" },
  { person_id: "per_fin", address: "rohan@qurepay.in", method: "github", checks: { syntax: true, mx: true, smtp: null, catchall: null }, status: "verified", verified_at: "2026-12-05" },
  { person_id: "per_spa", address: "srinath@agnikul.in", method: "pattern", checks: { syntax: true, mx: true, smtp: null, catchall: null }, status: "unknown", verified_at: "2026-12-05" },
];

describe("Warm-path scorer snapshot tests on 3 fake user profiles", () => {
  const dataset = { startups: STARTUPS, people: PEOPLE, claims: CLAIMS, emailCandidates: EMAILS };

  it("Profile 1 (IIT Madras + TypeScript + Devtools) ranks SigNoz top with true reasons", () => {
    const profile1: Claim[] = [
      { id: "u1", subject_type: "user", subject_id: "user_me", kind: "education", value: "IIT Madras", source_url: "cv", observed_at: "2026-12-05", confidence: 0.9 },
      { id: "u2", subject_type: "user", subject_id: "user_me", kind: "stack", value: "TypeScript", source_url: "cv", observed_at: "2026-12-05", confidence: 0.9 },
      { id: "u3", subject_type: "user", subject_id: "user_me", kind: "interest", value: "devtools", source_url: "answers", observed_at: "2026-12-05", confidence: 0.9 },
    ];
    const ranked = scoreAndRankMatches(profile1, dataset, { intent: "internship" });
    expect(ranked[0].startup.id).toBe("st_devtools");
    expect(ranked[0].person.id).toBe("per_dev");
    expect(ranked[0].top_reasons).toHaveLength(2);
    expect(ranked[0].alternative_person?.id).toBe("per_dev_2");
  });

  it("Profile 2 (IIT Bombay + Mumbai + Go + Fintech) ranks Mumbai fintech founder #1", () => {
    const profile2: Claim[] = [
      { id: "u1", subject_type: "user", subject_id: "user_me", kind: "education", value: "IIT Bombay", source_url: "cv", observed_at: "2026-12-05", confidence: 0.9 },
      { id: "u2", subject_type: "user", subject_id: "user_me", kind: "city", value: "Mumbai", source_url: "answers", observed_at: "2026-12-05", confidence: 0.9 },
      { id: "u3", subject_type: "user", subject_id: "user_me", kind: "stack", value: "Go", source_url: "cv", observed_at: "2026-12-05", confidence: 0.9 },
      { id: "u4", subject_type: "user", subject_id: "user_me", kind: "interest", value: "fintech", source_url: "answers", observed_at: "2026-12-05", confidence: 0.9 },
    ];
    const ranked = scoreAndRankMatches(profile2, dataset, { intent: "full-time" });
    expect(ranked[0].person.id).toBe("per_fin");
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
  });

  it("Profile 3 (Chennai + C++ + Space/Deeptech) ranks Agnikul Cosmos #1", () => {
    const profile3: Claim[] = [
      { id: "u1", subject_type: "user", subject_id: "user_me", kind: "city", value: "Chennai", source_url: "answers", observed_at: "2026-12-05", confidence: 0.9 },
      { id: "u2", subject_type: "user", subject_id: "user_me", kind: "stack", value: "C++", source_url: "cv", observed_at: "2026-12-05", confidence: 0.9 },
      { id: "u3", subject_type: "user", subject_id: "user_me", kind: "interest", value: "space", source_url: "answers", observed_at: "2026-12-05", confidence: 0.9 },
    ];
    const ranked = scoreAndRankMatches(profile3, dataset, { intent: "internship" });
    expect(ranked[0].startup.id).toBe("st_space");
  });

  it("applies over_contact_penalty when founder is already queued", () => {
    const profile: Claim[] = [
      { id: "u1", subject_type: "user", subject_id: "user_me", kind: "education", value: "IIT Madras", source_url: "cv", observed_at: "2026-12-05", confidence: 0.9 },
    ];
    const base = scoreAndRankMatches(profile, dataset, { intent: "internship" });
    const baseDev = base.find((r) => r.person.id === "per_dev")!;
    const penalized = scoreAndRankMatches(profile, dataset, {
      intent: "internship",
      queuedPersonIds: new Set(["per_dev"]),
    });
    const penDev = penalized.find((r) => r.person.id === "per_dev")!;
    expect(penDev.score).toBeLessThan(baseDev.score);
  });
});
