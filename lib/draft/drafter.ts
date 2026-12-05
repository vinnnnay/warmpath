import type {
  AskType,
  Claim,
  Draft,
  DraftSentence,
  DraftTone,
  Person,
  Startup,
  UserIntent,
  UserTemplate,
} from "@/lib/types";
import { checkDraftGrounding } from "@/lib/draft/groundingChecker";

export interface DraftInput {
  person: Person;
  startup: Startup;
  userClaims: Claim[];
  targetClaims: Claim[];
  sharedClaims: Claim[];
  userName: string;
  intent: UserIntent;
  tone?: DraftTone;
  askType?: AskType;
  attachCv?: boolean;
}

function pickBestClaim(claims: Claim[], preferredKinds: string[]): Claim | null {
  for (const kind of preferredKinds) {
    const match = claims.find((c) => c.kind === kind);
    if (match) return match;
  }
  return claims[0] || null;
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName;
}

function trimSentence(s: string): string {
  const t = s.trim().replace(/\.+$/, "");
  return t;
}

export function buildTemplateDraft(input: DraftInput): Draft {
  const tone: DraftTone = input.tone || "balanced";
  const askType: AskType = input.askType || "chat";
  const fName = firstName(input.person.name);

  // Pick deterministic best claims per slot
  const openerClaim = pickBestClaim(input.targetClaims, [
    "shipped",
    "writes_about",
    "stack",
    "employer",
  ]);
  const bridgeClaim = pickBestClaim(input.sharedClaims, [
    "education",
    "employer",
    "stack",
    "city",
    "skill",
    "interest",
  ]);
  const proofClaim = pickBestClaim(input.userClaims, [
    "shipped",
    "employer",
    "stack",
    "skill",
    "education",
  ]);
  const cityOrGoalClaim = pickBestClaim(input.userClaims, ["city", "interest", "education"]);
  const startupAnchorClaim =
    openerClaim || pickBestClaim(input.targetClaims, ["employer", "city", "interest"]);

  const allClaims = [...input.userClaims, ...input.targetClaims];
  const claimsById: Record<string, Claim> = {};
  for (const c of allClaims) claimsById[c.id] = c;

  const openerIds = openerClaim ? [openerClaim.id] : startupAnchorClaim ? [startupAnchorClaim.id] : [];
  const bridgeIds = bridgeClaim
    ? [
        bridgeClaim.id,
        ...input.userClaims
          .filter((u) => u.value.toLowerCase() === bridgeClaim.value.toLowerCase())
          .map((u) => u.id)
          .slice(0, 1),
      ]
    : [];
  const proofIds = proofClaim ? [proofClaim.id] : [];
  const askIds = [
    ...(startupAnchorClaim ? [startupAnchorClaim.id] : []),
    ...(cityOrGoalClaim ? [cityOrGoalClaim.id] : []),
  ];
  const signoffIds = proofClaim
    ? [proofClaim.id]
    : cityOrGoalClaim
    ? [cityOrGoalClaim.id]
    : openerIds;

  // Slot 1: Opener (specific, true hook about them)
  let openerText = "";
  const openerVal = openerClaim ? trimSentence(openerClaim.value) : input.startup.what_they_do;
  if (tone === "formal") {
    openerText = `Hi ${fName}, I noticed ${input.startup.name}'s work on ${openerVal}.`;
  } else if (tone === "casual") {
    openerText = `Hey ${fName} — saw ${input.startup.name} (${openerVal}) and had to reach out.`;
  } else {
    openerText = `Hi ${fName}, I have been following ${input.startup.name} and specifically noticed ${openerVal}.`;
  }

  // Slot 2: Bridge (shared ground if present, or city/domain anchor)
  const sentences: DraftSentence[] = [
    {
      id: "s_opener",
      slot: "opener",
      text: openerText,
      claim_ids: openerIds,
      grounded: true,
    },
  ];

  if (bridgeClaim) {
    const bVal = trimSentence(bridgeClaim.value);
    let bridgeText = "";
    if (bridgeClaim.kind === "education") {
      bridgeText =
        tone === "casual"
          ? `Fellow ${bVal} person here too.`
          : `We share an ${bVal} background, which made ${input.startup.name} stand out to me.`;
    } else if (bridgeClaim.kind === "city") {
      bridgeText = `I am also based around ${bVal} and tracking teams building here.`;
    } else if (bridgeClaim.kind === "stack" || bridgeClaim.kind === "skill") {
      bridgeText = `We both work with ${bVal}.`;
    } else {
      bridgeText = `There is clear overlap in ${bVal}.`;
    }
    sentences.push({
      id: "s_bridge",
      slot: "bridge",
      text: bridgeText,
      claim_ids: bridgeIds,
      grounded: true,
    });
  }

  // Slot 3: Proof (concrete thing the user built/did)
  if (proofClaim) {
    const pVal = trimSentence(proofClaim.value);
    let proofText = "";
    if (proofClaim.kind === "employer") {
      proofText = `Most recently I worked at ${pVal} and focused on shipping reliable product code.`;
    } else if (proofClaim.kind === "stack" || proofClaim.kind === "skill") {
      proofText = `I have been building production projects with ${pVal}.`;
    } else if (proofClaim.kind === "education") {
      proofText = `I am currently studying at ${pVal} and shipping side projects.`;
    } else {
      proofText =
        tone === "formal"
          ? `For context, I recently ${pVal.charAt(0).toLowerCase() + pVal.slice(1)}.`
          : `On my end: ${pVal}.`;
    }
    sentences.push({
      id: "s_proof",
      slot: "proof",
      text: proofText,
      claim_ids: proofIds,
      grounded: true,
    });
  }

  // Slot 4: Ask (small, specific, honest)
  let askText = "";
  const askLabel =
    input.intent === "internship"
      ? "an engineering internship"
      : input.intent === "full-time"
      ? "an early-career engineering role"
      : input.intent === "collab"
      ? "a small technical collaboration"
      : "advice on breaking into this space";

  if (askType === "micro_proof") {
    askText =
      tone === "casual"
        ? `Happy to send a quick 1-page teardown or small PR for ${input.startup.name} if useful as I explore ${askLabel}.`
        : `Would you be open to me sharing a short technical teardown for ${input.startup.name} as I look for ${askLabel}?`;
  } else if (askType === "referral") {
    askText = `If ${input.startup.name} is not taking folks for ${askLabel}, would you point me to the right person on your team?`;
  } else {
    askText =
      tone === "formal"
        ? `Would you have 15 minutes next week for a quick chat as I explore ${askLabel} at ${input.startup.name}?`
        : `Open to a 15-minute chat next week about ${askLabel} at ${input.startup.name}?`;
  }

  sentences.push({
    id: "s_ask",
    slot: "ask",
    text: askText,
    claim_ids: askIds.length > 0 ? askIds : openerIds,
    grounded: true,
  });

  // Slot 5: Sign-off
  const signoffText =
    tone === "formal"
      ? `Best regards, ${input.userName || "Candidate"}`
      : `Best, ${input.userName || "Candidate"}`;
  sentences.push({
    id: "s_signoff",
    slot: "signoff",
    text: signoffText,
    claim_ids: signoffIds,
    grounded: true,
  });

  const allowedNames = [
    input.person.name,
    fName,
    input.startup.name,
    input.userName || "Candidate",
  ];

  const report = checkDraftGrounding(sentences, { claimsById, allowedNames });

  const subject1 = bridgeClaim
    ? `${bridgeClaim.value} + ${input.startup.name} (${input.intent})`
    : `${input.startup.name} — ${input.intent} note`;
  const subject2 = proofClaim
    ? `Quick note on ${input.startup.name} (${trimSentence(proofClaim.value).slice(0, 34)})`
    : `15-min question on ${input.startup.name}`;

  return {
    id: `dr_${input.person.id}`,
    person_id: input.person.id,
    subject: subject1,
    subject_options: [subject1, subject2],
    sentences: report.sentences,
    tone,
    ask_type: askType,
    attach_cv: input.attachCv ?? true,
    version: 1,
    updated_at: new Date().toISOString(),
  };
}

export function generateFollowUpNudge(
  person: Person,
  startup: Startup,
  usedClaimIds: string[],
  userClaims: Claim[],
  targetClaims: Claim[],
  userName: string
): { subject: string; sentences: DraftSentence[]; allGrounded: boolean } {
  const fName = firstName(person.name);
  const usedSet = new Set(usedClaimIds);
  // Pick one NEW true claim instead of repeating old ones (preferring shipped/stack/skill)
  const unusedUserClaims = userClaims.filter((c) => !usedSet.has(c.id));
  const freshUserClaim =
    pickBestClaim(unusedUserClaims, ["shipped", "stack", "skill", "employer", "education"]) ||
    userClaims[0];
  const unusedTargetClaims = targetClaims.filter((c) => !usedSet.has(c.id));
  const freshTargetClaim = unusedTargetClaims[0] || targetClaims[0];

  const allClaims = [...userClaims, ...targetClaims];
  const claimsById: Record<string, Claim> = {};
  for (const c of allClaims) claimsById[c.id] = c;

  const s1: DraftSentence = {
    id: "nudge_1",
    slot: "opener",
    text: `Hi ${fName}, bumping my note on ${startup.name} once in case it got buried.`,
    claim_ids: freshTargetClaim ? [freshTargetClaim.id] : [],
    grounded: true,
  };
  const s2: DraftSentence = {
    id: "nudge_2",
    slot: "proof",
    text: freshUserClaim
      ? `One new update since last week: ${trimSentence(freshUserClaim.value)}.`
      : `Still keen to chat for 15 minutes when convenient.`,
    claim_ids: freshUserClaim ? [freshUserClaim.id] : freshTargetClaim ? [freshTargetClaim.id] : [],
    grounded: true,
  };
  const s3: DraftSentence = {
    id: "nudge_3",
    slot: "signoff",
    text: `Best, ${userName || "Candidate"}`,
    claim_ids: freshUserClaim ? [freshUserClaim.id] : freshTargetClaim ? [freshTargetClaim.id] : [],
    grounded: true,
  };

  const report = checkDraftGrounding([s1, s2, s3], {
    claimsById,
    allowedNames: [person.name, fName, startup.name, userName || "Candidate"],
  });

  return {
    subject: `Re: ${startup.name} — quick update`,
    sentences: report.sentences,
    allGrounded: report.allGrounded,
  };
}

export function fillUserTemplate(
  template: UserTemplate,
  vars: {
    founder_first_name: string;
    startup_name: string;
    opener_claim: string;
    shared_ground: string;
    user_proof: string;
    city: string;
    user_name: string;
  }
): { subject: string; body: string } {
  const replaceTokens = (txt: string) =>
    txt
      .replaceAll("{founder_first_name}", vars.founder_first_name)
      .replaceAll("{startup_name}", vars.startup_name)
      .replaceAll("{opener_claim}", vars.opener_claim)
      .replaceAll("{shared_ground}", vars.shared_ground)
      .replaceAll("{user_proof}", vars.user_proof)
      .replaceAll("{city}", vars.city)
      .replaceAll("{user_name}", vars.user_name);

  return {
    subject: replaceTokens(template.subject),
    body: replaceTokens(template.body),
  };
}
