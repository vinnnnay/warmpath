import Dexie, { type Table } from "dexie";
import type { Claim, Draft, Outreach, UserProfile, UserTemplate } from "@/lib/types";

export class WarmpathDB extends Dexie {
  userProfile!: Table<UserProfile, string>;
  userClaims!: Table<Claim, string>;
  drafts!: Table<Draft, string>;
  outreach!: Table<Outreach, string>;
  templates!: Table<UserTemplate, string>;

  constructor() {
    super("warmpath_local_db");
    this.version(1).stores({
      userProfile: "id",
      userClaims: "id, kind, source_url",
      drafts: "id, person_id, updated_at",
      outreach: "id, person_id, status, updated_at",
      templates: "id, kind",
    });
  }
}

export const db = new WarmpathDB();

export const DEFAULT_TEMPLATES: UserTemplate[] = [
  {
    id: "tpl_outreach_default",
    kind: "outreach",
    name: "Default Cold Outreach (Receipts-First)",
    subject: "{shared_ground} + {startup_name}",
    body: "Hi {founder_first_name}, I noticed {startup_name}'s work on {opener_claim}. {shared_ground} On my end, {user_proof}. Would you have 15 minutes next week for a quick chat? Best, {user_name}",
  },
  {
    id: "tpl_thank_you_default",
    kind: "thank_you",
    name: "Post-Chat Thank You",
    subject: "Thanks for the chat, {founder_first_name} ({startup_name})",
    body: "Hi {founder_first_name}, thank you for taking 15 minutes today to talk about {startup_name} and {opener_claim}. I really appreciated the context around {city}. I will follow up with {user_proof} shortly. Best, {user_name}",
  },
  {
    id: "tpl_follow_up_default",
    kind: "follow_up",
    name: "5-7 Day Gentle Follow-Up",
    subject: "Re: {startup_name} — quick update",
    body: "Hi {founder_first_name}, bumping my earlier note once in case it got buried. Quick update on my end: {user_proof}. Still keen for a 15-minute chat if you have a slot this week. Best, {user_name}",
  },
];

export async function ensureDefaultTemplates(): Promise<UserTemplate[]> {
  const count = await db.templates.count();
  if (count === 0) {
    await db.templates.bulkPut(DEFAULT_TEMPLATES);
  }
  return await db.templates.toArray();
}
