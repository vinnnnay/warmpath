export type SubjectType = "user" | "person" | "startup";

export type ClaimKind =
  | "education"
  | "employer"
  | "skill"
  | "interest"
  | "city"
  | "shipped"
  | "writes_about"
  | "stack";

export interface Claim {
  id: string;
  subject_type: SubjectType;
  subject_id: string;
  kind: ClaimKind;
  value: string;
  source_url: string; // URL, "cv", or "answers"
  observed_at: string;
  confidence: number; // 0..1
}

export interface RubricScores {
  pedigree: number;
  problem: number;
  engineering: number;
  traction: number;
  learning: number;
  runway: number;
}

export interface Startup {
  id: string;
  name: string;
  url: string;
  domain: string;
  city: string;
  domain_tags: string[];
  stage: string;
  founded_year: number;
  what_they_do: string;
  tech_signals: string[];
  hiring_signal: string;
  github_org?: string;
  pick_reason?: string;
  rubric?: RubricScores;
  rubric_total?: number;
  love_score: number; // 0..1
  sources: string[];
  robots_status?: string;
  published_emails?: string[];
}

export interface TimelineEntry {
  org: string;
  role: string;
  from: string;
  to: string;
  source: string;
}

export interface Person {
  id: string;
  startup_id: string;
  name: string;
  role: string;
  is_founder: boolean;
  links: {
    linkedin?: string;
    github?: string;
    x?: string;
    site?: string;
  };
  github_handle?: string;
  bio_short: string;
  timeline: TimelineEntry[];
}

export type EmailMethod = "published" | "pattern" | "github";
export type EmailStatus = "verified" | "risky" | "unknown" | "invalid";

export interface EmailCandidate {
  person_id: string;
  address: string;
  method: EmailMethod;
  checks: {
    syntax: boolean;
    mx: boolean;
    smtp: boolean | null;
    catchall: boolean | null;
  };
  mx_primary?: string;
  status: EmailStatus;
  verified_at: string;
}

export type UserIntent = "internship" | "full-time" | "advice" | "collab";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  intent: UserIntent;
  answers: {
    hometown_school: string;
    outside_work: string;
    goal_domain: string;
  };
  cv_filename?: string;
  cv_text?: string;
  locked: boolean;
  updated_at: string;
}

export type DraftSlot = "opener" | "bridge" | "proof" | "ask" | "signoff";
export type DraftTone = "formal" | "balanced" | "casual";
export type AskType = "chat" | "micro_proof" | "referral";

export interface DraftSentence {
  id: string;
  slot: DraftSlot;
  text: string;
  claim_ids: string[];
  grounded: boolean;
  violations?: string[];
}

export interface Draft {
  id: string;
  person_id: string;
  subject: string;
  subject_options: string[];
  sentences: DraftSentence[];
  tone: DraftTone;
  ask_type: AskType;
  attach_cv: boolean;
  scheduled_for?: {
    day: string;
    window: string;
  };
  confirmed_address?: string;
  version: number;
  updated_at: string;
}

export type OutreachStatus =
  | "Drafted"
  | "Test-sent"
  | "Sent"
  | "Replied"
  | "Chat booked"
  | "Meeting"
  | "Closed";

export interface Outreach {
  id: string;
  person_id: string;
  draft_id: string;
  status: OutreachStatus;
  sent_at?: string;
  followup_at?: string;
  chat_at?: string;
  notes: string;
  reply_snippet?: string;
  updated_at: string;
}

export interface UserTemplate {
  id: string;
  kind: "outreach" | "thank_you" | "follow_up";
  name: string;
  subject: string;
  body: string;
}

export interface MatchScoreBreakdown {
  semantic_fit: number; // 0..1
  shared_ground: number; // 0..1
  skill_need_match: number; // 0..1
  startup_quality: number; // 0..1
  reachability: number; // 0..1
  recency_bonus: number; // 0..1
  over_contact_penalty: number; // 0..1
}

export interface MatchReason {
  component: keyof MatchScoreBreakdown;
  label: string;
  contribution: number;
  claim_ids: string[];
}

export interface MatchResult {
  person: Person;
  startup: Startup;
  email: EmailCandidate | null;
  score: number; // 0..100
  breakdown: MatchScoreBreakdown;
  top_reasons: MatchReason[]; // top 2 contributing reasons
  all_shared_claims: Claim[];
  matched_user_claim_ids: string[];
  alternative_person?: Person | null; // "also consider the second founder"
}
