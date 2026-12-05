import type { Claim, DraftSentence } from "@/lib/types";

export interface GroundingContext {
  claimsById: Record<string, Claim>;
  allowedNames?: string[]; // e.g. founder's name, user's name, startup name if backed by claim
}

export interface GroundingReport {
  allGrounded: boolean;
  sentences: DraftSentence[];
  blockedCount: number;
}

const BANNED_PATTERNS: Array<[RegExp, string]> = [
  [/\b(?:i\s+)?love\s+what\s+you(?:'re|\s+are)\s+building\b/i, "Generic flattery ('love what you are building') without specific claim"],
  [/\bhuge\s+fan\s+of\s+your\s+work\b/i, "Generic flattery ('huge fan of your work')"],
  [/\brevolutionizing\s+the\s+industry\b/i, "Unsupported hype ('revolutionizing the industry')"],
  [/\bgame[\s-]changer\b/i, "Unsupported hype ('game-changer')"],
  [/\bmutual\s+(?:friend|connection)\s+suggested\b/i, "Invented mutual connection"],
  [/\bwe\s+met\s+at\b/i, "Unverified in-person meeting claim"],
  [/\bfollowing\s+up\s+on\s+our\s+earlier\s+chat\b/i, "Fabricated prior conversation"],
];

// Common capitalized English words that appear at the start of sentences or in normal prose
const COMMON_CAPS = new Set([
  "I", "Hi", "Hey", "Hello", "Dear", "We", "You", "Your", "My", "Our", "The", "A", "An",
  "This", "That", "These", "Those", "It", "Its", "In", "On", "At", "For", "From", "With",
  "By", "To", "Of", "As", "And", "But", "Or", "If", "Since", "While", "When", "Where",
  "Would", "Could", "Should", "Can", "Will", "May", "Might", "Also", "Plus", "Both",
  "Best", "Thanks", "Thank", "Regards", "Warm", "Warmly", "Cheers", "Looking", "Happy",
  "Quick", "Noticed", "Saw", "Read", "Built", "Shipped", "Worked", "Studied", "Grew",
  "Open", "Earlier", "Recently", "Currently", "Specifically", "Especially", "Even", "One",
  "New", "More", "Most", "Some", "Any", "Many", "Few", "Every", "Each", "Other",
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "January", "February", "March", "April", "June", "July", "August", "September",
  "October", "November", "December", "India", "Indian", "Startup", "Startups", "Founder",
  "Co-founder", "Engineer", "Engineering", "Intern", "Internship", "Team", "Product",
  "Full-stack", "Full", "Stack", "Backend", "Frontend", "System", "Systems", "Software",
  "Tech", "Tech-stack", "Coffee", "Chat", "Minute", "Minutes", "Week", "Next",
  "Question", "Teardown", "Demo", "Resume", "CV", "Email", "GitHub", "PR", "PRs", "API", "APIs",
  "UI", "UX", "AI", "ML", "LLM", "LLMs", "OSS", "SaaS", "B2B", "UPI", "EV", "CLI",
]);

function extractYearsAndNumbers(text: string): string[] {
  const matches = text.match(/\b\d+(?:\.\d+)?%?(?=\s|$|[.,!?;:)])/g) || [];
  // Allow standard small conversational counts like "15" in "15-minute chat" or "10" in "10-minute" or "1" in "1 question"
  return matches.filter((m) => !["1", "2", "5", "10", "15", "20"].includes(m));
}

function extractNamedEntities(text: string): string[] {
  // Capture capitalized tokens or multi-word capitalized phrases (e.g. "IIT Bombay", "Stripe", "Razorpay")
  const tokens = text.match(/\b[A-Z][A-Za-z0-9.+/-]{2,}(?:\s+[A-Z][A-Za-z0-9.+/-]{2,})*\b/g) || [];
  const entities: string[] = [];
  for (const phrase of tokens) {
    const words = phrase.split(/\s+/);
    const meaningful = words.filter((w) => !COMMON_CAPS.has(w) && !COMMON_CAPS.has(w.replace(/[.,!?;:]+$/, "")));
    if (meaningful.length > 0) {
      entities.push(meaningful.join(" ").replace(/[.,!?;:]+$/, ""));
    }
  }
  return entities;
}

export function checkSentenceGrounding(
  sentence: DraftSentence,
  ctx: GroundingContext
): DraftSentence {
  const violations: string[] = [];

  // 1. Must carry at least one valid claim_id
  const validClaims: Claim[] = [];
  for (const cid of sentence.claim_ids || []) {
    const claim = ctx.claimsById[cid];
    if (claim) {
      validClaims.push(claim);
    } else {
      violations.push(`Unknown claim ID: ${cid}`);
    }
  }

  if (validClaims.length === 0) {
    violations.push("Missing receipt: every sentence must reference at least one valid claim.");
  }

  // 2. Banned ungrounded flattery / fabrication patterns
  for (const [rx, msg] of BANNED_PATTERNS) {
    if (rx.test(sentence.text)) {
      violations.push(`Banned pattern: ${msg}`);
    }
  }

  // Build corpus of allowed ground truth from ONLY the referenced claims + explicit allowedNames (greeting/signoff names)
  const claimCorpus = validClaims.map((c) => `${c.value} ${c.source_url}`).join(" ").toLowerCase();
  const allowedLower = (ctx.allowedNames || []).map((n) => n.toLowerCase());

  // 3. Years and meaningful numbers must appear in the referenced claims
  const nums = extractYearsAndNumbers(sentence.text);
  for (const num of nums) {
    const cleanNum = num.replace(/%$/, "");
    if (!claimCorpus.includes(cleanNum.toLowerCase())) {
      violations.push(`Unverified number/year "${num}" not found in referenced claims.`);
    }
  }

  // 4. Named entities must appear in the referenced claims (or allowedNames like founder/user first name)
  const entities = extractNamedEntities(sentence.text);
  for (const ent of entities) {
    const entLower = ent.toLowerCase();
    const inClaims = claimCorpus.includes(entLower);
    const inSingleWordOfClaim = ent
      .split(/\s+/)
      .every((w) => w.length <= 2 || COMMON_CAPS.has(w) || claimCorpus.includes(w.toLowerCase()));
    const isAllowedPersonOrCompany = allowedLower.some(
      (a) => a === entLower || a.includes(entLower) || entLower.includes(a)
    );

    if (!inClaims && !inSingleWordOfClaim && !isAllowedPersonOrCompany) {
      violations.push(`Ungrounded entity "${ent}" not found in referenced claims.`);
    }
  }

  return {
    ...sentence,
    grounded: violations.length === 0,
    violations,
  };
}

export function checkDraftGrounding(
  sentences: DraftSentence[],
  ctx: GroundingContext
): GroundingReport {
  const checked = sentences.map((s) => checkSentenceGrounding(s, ctx));
  const blockedCount = checked.filter((s) => !s.grounded).length;
  return {
    allGrounded: blockedCount === 0,
    sentences: checked,
    blockedCount,
  };
}
