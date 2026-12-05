"use client";

import { create } from "zustand";
import type {
  Claim,
  Draft,
  Outreach,
  OutreachStatus,
  UserIntent,
  UserProfile,
  UserTemplate,
} from "@/lib/types";
import { db, ensureDefaultTemplates } from "@/lib/store/db";
import { loadStaticBundle, type LoadedBundle } from "@/lib/data/loadBundle";

interface WarmpathState {
  hydrated: boolean;
  bundleLoading: boolean;
  bundleError: string | null;
  bundle: LoadedBundle | null;

  profile: UserProfile;
  userClaims: Claim[];
  drafts: Record<string, Draft>; // keyed by person_id
  outreach: Record<string, Outreach>; // keyed by person_id
  templates: UserTemplate[];

  // Filter state for Matches
  filterCities: string[];
  filterDomains: string[];
  filterStages: string[];
  searchQuery: string;

  hydrate: () => Promise<void>;
  setProfile: (patch: Partial<UserProfile>) => Promise<void>;
  setIntent: (intent: UserIntent) => Promise<void>;
  setUserClaims: (claims: Claim[]) => Promise<void>;
  addUserClaim: (claim: Claim) => Promise<void>;
  updateUserClaim: (id: string, value: string) => Promise<void>;
  removeUserClaim: (id: string) => Promise<void>;
  lockClaims: (locked: boolean) => Promise<void>;

  saveDraft: (draft: Draft) => Promise<void>;
  upsertOutreach: (
    personId: string,
    draftId: string,
    status: OutreachStatus,
    extra?: Partial<Outreach>
  ) => Promise<void>;
  saveTemplate: (tpl: UserTemplate) => Promise<void>;
  setFilters: (patch: {
    filterCities?: string[];
    filterDomains?: string[];
    filterStages?: string[];
    searchQuery?: string;
  }) => void;
  resetLocalData: () => Promise<void>;
}

const DEFAULT_PROFILE: UserProfile = {
  id: "default",
  name: "",
  email: process.env.NEXT_PUBLIC_USER_TEST_EMAIL || "",
  intent: "internship",
  answers: {
    hometown_school: "",
    outside_work: "",
    goal_domain: "",
  },
  locked: false,
  updated_at: new Date().toISOString(),
};

export const useWarmpathStore = create<WarmpathState>((set, get) => ({
  hydrated: false,
  bundleLoading: false,
  bundleError: null,
  bundle: null,

  profile: DEFAULT_PROFILE,
  userClaims: [],
  drafts: {},
  outreach: {},
  templates: [],

  filterCities: [],
  filterDomains: [],
  filterStages: [],
  searchQuery: "",

  hydrate: async () => {
    if (!get().bundle && !get().bundleLoading) {
      set({ bundleLoading: true, bundleError: null });
      loadStaticBundle()
        .then((bundle) => set({ bundle, bundleLoading: false }))
        .catch((err) =>
          set({
            bundleError: err instanceof Error ? err.message : "Failed to load dataset",
            bundleLoading: false,
          })
        );
    }

    if (get().hydrated) return;

    try {
      const [storedProfile, storedClaims, storedDrafts, storedOutreach, storedTemplates] =
        await Promise.all([
          db.userProfile.get("default"),
          db.userClaims.toArray(),
          db.drafts.toArray(),
          db.outreach.toArray(),
          ensureDefaultTemplates(),
        ]);

      const draftsMap: Record<string, Draft> = {};
      for (const d of storedDrafts) draftsMap[d.person_id] = d;

      const outreachMap: Record<string, Outreach> = {};
      for (const o of storedOutreach) outreachMap[o.person_id] = o;

      set({
        hydrated: true,
        profile: storedProfile || DEFAULT_PROFILE,
        userClaims: storedClaims,
        drafts: draftsMap,
        outreach: outreachMap,
        templates: storedTemplates,
      });
    } catch {
      set({ hydrated: true });
    }
  },

  setProfile: async (patch) => {
    const next: UserProfile = {
      ...get().profile,
      ...patch,
      answers: {
        ...get().profile.answers,
        ...(patch.answers || {}),
      },
      updated_at: new Date().toISOString(),
    };
    set({ profile: next });
    await db.userProfile.put(next);
  },

  setIntent: async (intent) => {
    await get().setProfile({ intent });
  },

  setUserClaims: async (claims) => {
    set({ userClaims: claims });
    await db.transaction("rw", db.userClaims, async () => {
      await db.userClaims.clear();
      await db.userClaims.bulkPut(claims);
    });
  },

  addUserClaim: async (claim) => {
    const next = [...get().userClaims, claim];
    set({ userClaims: next });
    await db.userClaims.put(claim);
  },

  updateUserClaim: async (id, value) => {
    const next = get().userClaims.map((c) => (c.id === id ? { ...c, value } : c));
    set({ userClaims: next });
    await db.userClaims.update(id, { value });
  },

  removeUserClaim: async (id) => {
    const next = get().userClaims.filter((c) => c.id !== id);
    set({ userClaims: next });
    await db.userClaims.delete(id);
  },

  lockClaims: async (locked) => {
    await get().setProfile({ locked });
  },

  saveDraft: async (draft) => {
    const next = { ...get().drafts, [draft.person_id]: draft };
    set({ drafts: next });
    await db.drafts.put(draft);
  },

  upsertOutreach: async (personId, draftId, status, extra) => {
    const existing = get().outreach[personId];
    const now = new Date().toISOString();
    const defaultFollowup =
      status === "Sent" && !existing?.followup_at
        ? new Date(Date.now() + 6 * 86400_000).toISOString().slice(0, 10)
        : existing?.followup_at;

    const record: Outreach = {
      id: existing?.id || `out_${personId}`,
      person_id: personId,
      draft_id: draftId || existing?.draft_id || `dr_${personId}`,
      status,
      sent_at: status === "Sent" && !existing?.sent_at ? now : existing?.sent_at,
      followup_at: defaultFollowup,
      chat_at: existing?.chat_at,
      notes: existing?.notes || "",
      reply_snippet: existing?.reply_snippet,
      ...extra,
      updated_at: now,
    };

    set({ outreach: { ...get().outreach, [personId]: record } });
    await db.outreach.put(record);
  },

  saveTemplate: async (tpl) => {
    const existing = get().templates;
    const next = existing.some((t) => t.id === tpl.id)
      ? existing.map((t) => (t.id === tpl.id ? tpl : t))
      : [...existing, tpl];
    set({ templates: next });
    await db.templates.put(tpl);
  },

  setFilters: (patch) => set(patch),

  resetLocalData: async () => {
    await Promise.all([
      db.userProfile.clear(),
      db.userClaims.clear(),
      db.drafts.clear(),
      db.outreach.clear(),
    ]);
    set({
      profile: DEFAULT_PROFILE,
      userClaims: [],
      drafts: {},
      outreach: {},
    });
  },
}));
