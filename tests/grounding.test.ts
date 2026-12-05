import { describe, expect, it } from "vitest";
import { checkDraftGrounding, checkSentenceGrounding } from "@/lib/draft/groundingChecker";
import { buildTemplateDraft, generateFollowUpNudge } from "@/lib/draft/drafter";
import type { Claim, DraftSentence, Person, Startup } from "@/lib/types";

const CLAIMS: Record<string, Claim> = {
  c_st_ship: {
    id: "c_st_ship",
    subject_type: "startup",
    subject_id: "st_signoz",
    kind: "shipped",
    value: "OpenTelemetry-native observability platform built on ClickHouse",
    source_url: "https://signoz.io",
    observed_at: "2026-12-05T00:00:00Z",
    confidence: 0.95,
  },
  c_st_year: {
    id: "c_st_year",
    subject_type: "startup",
    subject_id: "st_signoz",
    kind: "shipped",
    value: "Founded in 2021",
    source_url: "https://signoz.io",
    observed_at: "2026-12-05T00:00:00Z",
    confidence: 0.95,
  },
  c_p_edu: {
    id: "c_p_edu",
    subject_type: "person",
    subject_id: "per_signoz_1",
    kind: "education",
    value: "IIT Madras",
    source_url: "https://signoz.io",
    observed_at: "2026-12-05T00:00:00Z",
    confidence: 0.9,
  },
  c_u_edu: {
    id: "c_u_edu",
    subject_type: "user",
    subject_id: "user_me",
    kind: "education",
    value: "IIT Madras",
    source_url: "cv",
    observed_at: "2026-12-05T00:00:00Z",
    confidence: 0.95,
  },
  c_u_ship: {
    id: "c_u_ship",
    subject_type: "user",
    subject_id: "user_me",
    kind: "shipped",
    value: "Built a webhook replay tool at Razorpay cutting debugging time by 40%",
    source_url: "cv",
    observed_at: "2026-12-05T00:00:00Z",
    confidence: 0.9,
  },
  c_u_stack: {
    id: "c_u_stack",
    subject_type: "user",
    subject_id: "user_me",
    kind: "stack",
    value: "TypeScript and ClickHouse",
    source_url: "cv",
    observed_at: "2026-12-05T00:00:00Z",
    confidence: 0.9,
  },
};

const PERSON: Person = {
  id: "per_signoz_1",
  startup_id: "st_signoz",
  name: "Pranay Prateek",
  role: "Co-founder & CEO",
  is_founder: true,
  links: { site: "https://signoz.io" },
  bio_short: "Co-founder at SigNoz.",
  timeline: [],
};

const STARTUP: Startup = {
  id: "st_signoz",
  name: "SigNoz",
  url: "https://signoz.io",
  domain: "signoz.io",
  city: "Bengaluru",
  domain_tags: ["devtools", "observability", "open-source"],
  stage: "Series A",
  founded_year: 2021,
  what_they_do: "OpenTelemetry-native observability platform built on ClickHouse.",
  tech_signals: ["Go", "TypeScript", "ClickHouse"],
  hiring_signal: "Hiring backend and frontend engineers",
  love_score: 0.9,
  sources: ["https://signoz.io"],
};

describe("Grounding checker (deterministic)", () => {
  const ctx = {
    claimsById: CLAIMS,
    allowedNames: ["Pranay Prateek", "Pranay", "SigNoz", "Aarav Sharma", "Aarav"],
  };

  it("blocks a sentence with no claim ID", () => {
    const res = checkSentenceGrounding(
      {
        id: "s1",
        slot: "opener",
        text: "Hi Pranay, saw SigNoz is growing fast.",
        claim_ids: [],
        grounded: true,
      },
      ctx
    );
    expect(res.grounded).toBe(false);
    expect(res.violations?.some((v) => v.includes("Missing receipt"))).toBe(true);
  });

  it("blocks invented company names not present in referenced claims", () => {
    const res = checkSentenceGrounding(
      {
        id: "s2",
        slot: "proof",
        text: "I previously built billing pipelines at Stripe.",
        claim_ids: ["c_u_ship"],
        grounded: true,
      },
      ctx
    );
    expect(res.grounded).toBe(false);
    expect(res.violations?.some((v) => v.includes("Stripe"))).toBe(true);
  });

  it("blocks wrong years not matching referenced claims", () => {
    const res = checkSentenceGrounding(
      {
        id: "s3",
        slot: "opener",
        text: "I saw SigNoz was founded in 2018.",
        claim_ids: ["c_st_year"],
        grounded: true,
      },
      ctx
    );
    expect(res.grounded).toBe(false);
    expect(res.violations?.some((v) => v.includes("2018"))).toBe(true);
  });

  it("blocks wrong numbers/percentages not matching referenced claims", () => {
    const res = checkSentenceGrounding(
      {
        id: "s4",
        slot: "proof",
        text: "My tool at Razorpay cut debugging time by 85%.",
        claim_ids: ["c_u_ship"],
        grounded: true,
      },
      ctx
    );
    expect(res.grounded).toBe(false);
    expect(res.violations?.some((v) => v.includes("85%"))).toBe(true);
  });

  it("blocks unsupported flattery and invented mutual connections", () => {
    const sentences: DraftSentence[] = [
      {
        id: "f1",
        slot: "opener",
        text: "Hi Pranay, I love what you are building at SigNoz!",
        claim_ids: ["c_st_ship"],
        grounded: true,
      },
      {
        id: "f2",
        slot: "bridge",
        text: "Our mutual friend suggested I reach out.",
        claim_ids: ["c_p_edu"],
        grounded: true,
      },
    ];
    const report = checkDraftGrounding(sentences, ctx);
    expect(report.allGrounded).toBe(false);
    expect(report.blockedCount).toBe(2);
  });

  it("produces 100% grounded template drafts and follow-up nudges", () => {
    const draft = buildTemplateDraft({
      person: PERSON,
      startup: STARTUP,
      userClaims: [CLAIMS.c_u_edu, CLAIMS.c_u_ship, CLAIMS.c_u_stack],
      targetClaims: [CLAIMS.c_st_ship, CLAIMS.c_st_year, CLAIMS.c_p_edu],
      sharedClaims: [CLAIMS.c_p_edu],
      userName: "Aarav Sharma",
      intent: "internship",
      tone: "balanced",
      askType: "chat",
    });

    expect(draft.sentences.length).toBeGreaterThanOrEqual(4);
    expect(draft.sentences.every((s) => s.grounded && s.claim_ids.length > 0)).toBe(true);

    const nudge = generateFollowUpNudge(
      PERSON,
      STARTUP,
      ["c_u_ship", "c_st_ship"],
      [CLAIMS.c_u_edu, CLAIMS.c_u_ship, CLAIMS.c_u_stack],
      [CLAIMS.c_st_ship, CLAIMS.c_st_year, CLAIMS.c_p_edu],
      "Aarav Sharma"
    );
    expect(nudge.allGrounded).toBe(true);
    expect(nudge.sentences.some((s) => s.text.includes("TypeScript"))).toBe(true);
  });
});
