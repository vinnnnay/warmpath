import type {
  Claim,
  EmailCandidate,
  MatchReason,
  MatchResult,
  MatchScoreBreakdown,
  Person,
  Startup,
  UserIntent,
} from "@/lib/types";
import { cosineSimilarity, embedText, extractRowVector } from "@/lib/match/embed";

/**
 * Single config table for Warm-path score weights (total positive max = 95 + base, clamped 0..100).
 * Weights sum: 35 + 20 + 15 + 10 + 10 + 5 = 95, minus up to 5 over_contact_penalty.
 */
export const MATCH_WEIGHTS = {
  semantic_fit: 35,
  shared_ground: 20,
  skill_need_match: 15,
  startup_quality: 10,
  reachability: 10,
  recency_bonus: 5,
  over_contact_penalty: 5,
} as const;

export interface MatchFilterOptions {
  intent: UserIntent;
  cities?: string[];
  domains?: string[];
  stages?: string[];
  searchQuery?: string;
  queuedPersonIds?: Set<string>;
  queuedStartupIds?: Set<string>;
  maxResultsPerStartup?: number;
}

export interface DatasetInput {
  startups: Startup[];
  people: Person[];
  claims: Claim[];
  emailCandidates: EmailCandidate[];
  embeddingsBin?: ArrayBuffer | null;
  embeddingIndex?: Record<string, number>;
}

function normToken(s: string): string {
  return s.toLowerCase().trim().replace(/[^a-z0-9+#. ]+/g, "");
}

function claimsOverlap(a: Claim, b: Claim): boolean {
  const va = normToken(a.value);
  const vb = normToken(b.value);
  if (!va || !vb) return false;
  if (va === vb) return true;
  if (va.length >= 4 && vb.length >= 4 && (va.includes(vb) || vb.includes(va))) {
    return true;
  }
  return false;
}

export function stageAFilter(
  person: Person,
  startup: Startup,
  filters: MatchFilterOptions
): boolean {
  if (filters.cities && filters.cities.length > 0) {
    const citySet = new Set(filters.cities.map((c) => c.toLowerCase()));
    if (!citySet.has(startup.city.toLowerCase())) return false;
  }

  if (filters.domains && filters.domains.length > 0) {
    const domSet = new Set(filters.domains.map((d) => d.toLowerCase()));
    const hasDomain = startup.domain_tags.some((t) => domSet.has(t.toLowerCase()));
    if (!hasDomain) return false;
  }

  if (filters.stages && filters.stages.length > 0) {
    const stSet = new Set(filters.stages.map((s) => s.toLowerCase()));
    if (!stSet.has(startup.stage.toLowerCase())) return false;
  }

  if (filters.searchQuery && filters.searchQuery.trim().length > 0) {
    const q = filters.searchQuery.toLowerCase().trim();
    const hay = [
      person.name,
      person.role,
      startup.name,
      startup.city,
      startup.what_they_do,
      startup.domain_tags.join(" "),
      startup.tech_signals.join(" "),
    ]
      .join(" ")
      .toLowerCase();
    if (!hay.includes(q)) return false;
  }

  return true;
}

export function scoreAndRankMatches(
  userClaims: Claim[],
  dataset: DatasetInput,
  filters: MatchFilterOptions
): MatchResult[] {
  const startupMap = new Map(dataset.startups.map((s) => [s.id, s]));
  const emailByPerson = new Map<string, EmailCandidate>();
  for (const e of dataset.emailCandidates) {
    const existing = emailByPerson.get(e.person_id);
    const rank = { verified: 3, risky: 2, unknown: 1, invalid: 0 };
    if (!existing || rank[e.status] > rank[existing.status]) {
      emailByPerson.set(e.person_id, e);
    }
  }

  const claimsBySubject = new Map<string, Claim[]>();
  for (const c of dataset.claims) {
    const key = `${c.subject_type}:${c.subject_id}`;
    const arr = claimsBySubject.get(key) || [];
    arr.push(c);
    claimsBySubject.set(key, arr);
  }

  const peopleByStartup = new Map<string, Person[]>();
  for (const p of dataset.people) {
    const arr = peopleByStartup.get(p.startup_id) || [];
    arr.push(p);
    peopleByStartup.set(p.startup_id, arr);
  }

  const userQueryText = userClaims.map((c) => c.value).join(" ") + ` ${filters.intent}`;
  const userVec = embedText(userQueryText);

  const userSkills = userClaims.filter((c) => c.kind === "skill" || c.kind === "stack");
  const userGround = userClaims.filter((c) =>
    ["education", "employer", "city", "stack", "skill", "interest"].includes(c.kind)
  );

  const rawResults: MatchResult[] = [];

  for (const person of dataset.people) {
    const startup = startupMap.get(person.startup_id);
    if (!startup) continue;
    if (!stageAFilter(person, startup, filters)) continue;

    const pClaims = claimsBySubject.get(`person:${person.id}`) || [];
    const sClaims = claimsBySubject.get(`startup:${startup.id}`) || [];
    const targetClaims = [...pClaims, ...sClaims];

    // 1. semantic_fit (0..1)
    let targetVec: Float32Array;
    if (
      dataset.embeddingsBin &&
      dataset.embeddingIndex &&
      typeof dataset.embeddingIndex[person.id] === "number"
    ) {
      targetVec = extractRowVector(
        dataset.embeddingsBin,
        dataset.embeddingIndex[person.id]
      );
    } else {
      const targetText = [
        person.name,
        person.role,
        person.bio_short,
        startup.name,
        startup.city,
        startup.what_they_do,
        startup.domain_tags.join(" "),
        startup.tech_signals.join(" "),
        targetClaims.map((c) => c.value).join(" "),
      ].join(" ");
      targetVec = embedText(targetText);
    }
    const rawCos = cosineSimilarity(userVec, targetVec);
    // Map cosine [0, 0.55] -> [0, 1] smoothly
    const semantic_fit = Math.max(0, Math.min(1, rawCos / 0.5));

    // 2. shared_ground (0..1)
    const sharedClaims: Claim[] = [];
    const matchedUserIds = new Set<string>();
    const sharedCategories = new Set<string>();
    for (const uc of userGround) {
      for (const tc of targetClaims) {
        if (claimsOverlap(uc, tc)) {
          if (!sharedClaims.some((x) => x.id === tc.id)) sharedClaims.push(tc);
          matchedUserIds.add(uc.id);
          sharedCategories.add(tc.kind);
        }
      }
    }
    const shared_ground = Math.min(1, sharedClaims.length * 0.3 + sharedCategories.size * 0.15);

    // 3. skill_need_match (0..1)
    const startupTechText = (
      startup.tech_signals.join(" ") +
      " " +
      startup.hiring_signal +
      " " +
      startup.what_they_do
    ).toLowerCase();
    const matchedSkills: string[] = [];
    const skillClaimIds: string[] = [];
    for (const sk of userSkills) {
      if (startupTechText.includes(sk.value.toLowerCase())) {
        matchedSkills.push(sk.value);
        skillClaimIds.push(sk.id);
      }
    }
    for (const tc of targetClaims) {
      if (
        (tc.kind === "stack" || tc.kind === "skill") &&
        userSkills.some((us) => claimsOverlap(us, tc)) &&
        !skillClaimIds.includes(tc.id)
      ) {
        skillClaimIds.push(tc.id);
      }
    }
    const skill_need_match =
      userSkills.length > 0
        ? Math.min(1, matchedSkills.length / Math.min(4, userSkills.length))
        : 0.35;

    // 4. startup_quality (0..1)
    const startup_quality = Math.max(0, Math.min(1, startup.love_score));

    // 5. reachability (0..1)
    const email = emailByPerson.get(person.id) || null;
    const emailScore =
      email?.status === "verified"
        ? 0.7
        : email?.status === "risky"
        ? 0.4
        : email?.status === "unknown"
        ? 0.25
        : 0;
    const activeOnline = person.github_handle || person.links.github || person.links.x ? 0.3 : 0.1;
    const reachability = Math.min(1, emailScore + activeOnline);

    // 6. recency_bonus (0..1)
    const recency_bonus =
      startup.founded_year >= 2021 || ["Seed", "Series A"].includes(startup.stage)
        ? 1.0
        : 0.45;

    // 7. over_contact_penalty (0..1)
    let over_contact_penalty = 0;
    if (filters.queuedPersonIds?.has(person.id)) {
      over_contact_penalty = 1.0;
    } else if (filters.queuedStartupIds?.has(startup.id)) {
      over_contact_penalty = 0.6;
    } else if (
      filters.intent === "internship" &&
      ["Growth", "Public"].includes(startup.stage) &&
      person.role.toLowerCase().includes("ceo")
    ) {
      // CEO of a late-stage public/growth firm is often too senior for a cold internship email
      over_contact_penalty = 0.5;
    }

    const breakdown: MatchScoreBreakdown = {
      semantic_fit,
      shared_ground,
      skill_need_match,
      startup_quality,
      reachability,
      recency_bonus,
      over_contact_penalty,
    };

    const weighted =
      MATCH_WEIGHTS.semantic_fit * semantic_fit +
      MATCH_WEIGHTS.shared_ground * shared_ground +
      MATCH_WEIGHTS.skill_need_match * skill_need_match +
      MATCH_WEIGHTS.startup_quality * startup_quality +
      MATCH_WEIGHTS.reachability * reachability +
      MATCH_WEIGHTS.recency_bonus * recency_bonus -
      MATCH_WEIGHTS.over_contact_penalty * over_contact_penalty;

    const score = Math.max(0, Math.min(100, Math.round(weighted)));

    // Generate true, explainable reasons strictly from non-zero components
    const candidates: MatchReason[] = [];

    if (sharedClaims.length > 0) {
      const topShared = sharedClaims.slice(0, 2).map((c) => c.value).join(" & ");
      candidates.push({
        component: "shared_ground",
        label: `Shared ground: ${topShared}`,
        contribution: MATCH_WEIGHTS.shared_ground * shared_ground,
        claim_ids: sharedClaims.map((c) => c.id),
      });
    }

    if (matchedSkills.length > 0) {
      candidates.push({
        component: "skill_need_match",
        label: `Stack match: ${matchedSkills.slice(0, 3).join(", ")}`,
        contribution: MATCH_WEIGHTS.skill_need_match * skill_need_match,
        claim_ids: skillClaimIds,
      });
    }

    candidates.push({
      component: "semantic_fit",
      label: `Domain fit: ${startup.domain_tags.slice(0, 2).join(", ") || startup.city}`,
      contribution: MATCH_WEIGHTS.semantic_fit * semantic_fit,
      claim_ids: sClaims.slice(0, 2).map((c) => c.id),
    });

    if (startup.rubric_total && startup.rubric_total >= 24) {
      candidates.push({
        component: "startup_quality",
        label: `High craft score (${startup.rubric_total}/30)`,
        contribution: MATCH_WEIGHTS.startup_quality * startup_quality,
        claim_ids: sClaims.slice(0, 1).map((c) => c.id),
      });
    }

    if (email?.status === "verified") {
      candidates.push({
        component: "reachability",
        label: `Verified ${email.method} email`,
        contribution: MATCH_WEIGHTS.reachability * reachability,
        claim_ids: pClaims.slice(0, 1).map((c) => c.id),
      });
    }

    candidates.sort((a, b) => b.contribution - a.contribution);
    const top_reasons = candidates.slice(0, 2);

    const peers = (peopleByStartup.get(startup.id) || []).filter((x) => x.id !== person.id);
    const alternative_person = peers.length > 0 ? peers[0] : null;

    rawResults.push({
      person,
      startup,
      email,
      score,
      breakdown,
      top_reasons,
      all_shared_claims: sharedClaims,
      matched_user_claim_ids: Array.from(matchedUserIds),
      alternative_person,
    });
  }

  rawResults.sort((a, b) => b.score - a.score);

  // Anti-spam fairness rule: cap founders per startup in ranked view if requested
  const cap = filters.maxResultsPerStartup ?? 2;
  const startupCounts = new Map<string, number>();
  const finalResults: MatchResult[] = [];
  for (const r of rawResults) {
    const count = startupCounts.get(r.startup.id) || 0;
    if (count >= cap) continue;
    startupCounts.set(r.startup.id, count + 1);
    finalResults.push(r);
  }

  return finalResults;
}
