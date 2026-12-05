"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Keyboard,
  Mail,
  Paperclip,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { buildTemplateDraft } from "@/lib/draft/drafter";
import { checkDraftGrounding } from "@/lib/draft/groundingChecker";
import { scoreAndRankMatches } from "@/lib/match/scorer";
import {
  getConfiguredTestUserEmail,
  isAssignmentModeEnabled,
  validateRecipientForAssignmentMode,
} from "@/lib/safety";
import { useWarmpathStore } from "@/lib/store/useWarmpathStore";
import type {
  AskType,
  Claim,
  Draft,
  DraftSentence,
  DraftTone,
  MatchResult,
} from "@/lib/types";

function DraftStudioInner() {
  const searchParams = useSearchParams();
  const requestedPersonId = searchParams.get("person");

  const bundle = useWarmpathStore((s) => s.bundle);
  const bundleLoading = useWarmpathStore((s) => s.bundleLoading);
  const profile = useWarmpathStore((s) => s.profile);
  const userClaims = useWarmpathStore((s) => s.userClaims);
  const drafts = useWarmpathStore((s) => s.drafts);
  const outreach = useWarmpathStore((s) => s.outreach);
  const saveDraft = useWarmpathStore((s) => s.saveDraft);
  const upsertOutreach = useWarmpathStore((s) => s.upsertOutreach);

  const ranked: MatchResult[] = useMemo(() => {
    if (!bundle) return [];
    return scoreAndRankMatches(
      userClaims,
      {
        startups: bundle.startups,
        people: bundle.people,
        claims: bundle.claims,
        emailCandidates: bundle.emailCandidates,
        embeddingsBin: bundle.embeddingsBin,
        embeddingIndex: bundle.meta.embedding_index,
      },
      { intent: profile.intent }
    );
  }, [bundle, userClaims, profile.intent]);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [hoveredSentenceId, setHoveredSentenceId] = useState<string | null>(null);
  const [editingSentenceId, setEditingSentenceId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [confirmedAddress, setConfirmedAddress] = useState(false);

  // Generation queue UI state (Section 22.2)
  const [queueProgress, setQueueProgress] = useState<{
    active: boolean;
    done: number;
    total: number;
  }>({ active: false, done: 0, total: 0 });
  const [cancelledQueue, setCancelledQueue] = useState(false);

  // Send feedback state
  const [sendFeedback, setSendFeedback] = useState<{
    kind: "ok" | "error";
    message: string;
    previewUrl?: string | null;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [selfTestEmail, setSelfTestEmail] = useState(
    profile.email || getConfiguredTestUserEmail() || ""
  );

  useEffect(() => {
    if (profile.email && !selfTestEmail) {
      setSelfTestEmail(profile.email);
    }
  }, [profile.email, selfTestEmail]);

  useEffect(() => {
    if (!requestedPersonId || ranked.length === 0) return;
    const idx = ranked.findIndex((r) => r.person.id === requestedPersonId);
    if (idx >= 0) setSelectedIndex(idx);
  }, [requestedPersonId, ranked]);

  const activeMatch = ranked[selectedIndex] || null;

  const targetClaims = useMemo(() => {
    if (!bundle || !activeMatch) return [];
    return bundle.claims.filter(
      (c) =>
        (c.subject_type === "person" && c.subject_id === activeMatch.person.id) ||
        (c.subject_type === "startup" && c.subject_id === activeMatch.startup.id)
    );
  }, [bundle, activeMatch]);

  const claimsById = useMemo(() => {
    const map: Record<string, Claim> = {};
    for (const c of userClaims) map[c.id] = c;
    for (const c of targetClaims) map[c.id] = c;
    return map;
  }, [userClaims, targetClaims]);

  const activeDraft: Draft | null = useMemo(() => {
    if (!activeMatch) return null;
    const existing = drafts[activeMatch.person.id];
    if (existing) {
      const checked = checkDraftGrounding(existing.sentences, {
        claimsById,
        allowedNames: [
          activeMatch.person.name,
          activeMatch.person.name.split(/\s+/)[0],
          activeMatch.startup.name,
          profile.name || "Candidate",
        ],
      });
      return { ...existing, sentences: checked.sentences };
    }
    return buildTemplateDraft({
      person: activeMatch.person,
      startup: activeMatch.startup,
      userClaims,
      targetClaims,
      sharedClaims: activeMatch.all_shared_claims,
      userName: profile.name || "Candidate",
      intent: profile.intent,
      tone: "balanced",
      askType: "chat",
      attachCv: true,
    });
  }, [activeMatch, drafts, claimsById, userClaims, targetClaims, profile.name, profile.intent]);

  // Reset confirmation checkbox when switching founder
  useEffect(() => {
    setConfirmedAddress(Boolean(activeDraft?.confirmed_address));
    setEditingSentenceId(null);
    setHoveredSentenceId(null);
    setSendFeedback(null);
  }, [activeMatch?.person.id, activeDraft?.confirmed_address]);

  const regenerateDraft = useCallback(
    async (opts?: { tone?: DraftTone; askType?: AskType }) => {
      if (!activeMatch || !activeDraft) return;
      const fresh = buildTemplateDraft({
        person: activeMatch.person,
        startup: activeMatch.startup,
        userClaims,
        targetClaims,
        sharedClaims: activeMatch.all_shared_claims,
        userName: profile.name || "Candidate",
        intent: profile.intent,
        tone: opts?.tone ?? activeDraft.tone,
        askType: opts?.askType ?? activeDraft.ask_type,
        attachCv: activeDraft.attach_cv,
      });
      await saveDraft({
        ...fresh,
        scheduled_for: activeDraft.scheduled_for,
        confirmed_address: activeDraft.confirmed_address,
        version: activeDraft.version + 1,
      });
    },
    [activeMatch, activeDraft, userClaims, targetClaims, profile.name, profile.intent, saveDraft]
  );

  const handleBatchGenerateTop5 = async () => {
    if (!bundle || ranked.length === 0) return;
    const top5 = ranked.slice(0, 5);
    setCancelledQueue(false);
    setQueueProgress({ active: true, done: 0, total: top5.length });
    for (let i = 0; i < top5.length; i++) {
      if (cancelledQueue) break;
      const m = top5[i];
      const tClaims = bundle.claims.filter(
        (c) =>
          (c.subject_type === "person" && c.subject_id === m.person.id) ||
          (c.subject_type === "startup" && c.subject_id === m.startup.id)
      );
      const fresh = buildTemplateDraft({
        person: m.person,
        startup: m.startup,
        userClaims,
        targetClaims: tClaims,
        sharedClaims: m.all_shared_claims,
        userName: profile.name || "Candidate",
        intent: profile.intent,
      });
      await saveDraft(fresh);
      setQueueProgress({ active: true, done: i + 1, total: top5.length });
      await new Promise((r) => setTimeout(r, 120));
    }
    setQueueProgress({ active: false, done: top5.length, total: top5.length });
  };

  const handleSaveSentenceEdit = async (sentence: DraftSentence) => {
    if (!activeDraft || !activeMatch) return;
    const updatedSentences = activeDraft.sentences.map((s) =>
      s.id === sentence.id ? { ...s, text: editingText } : s
    );
    const checked = checkDraftGrounding(updatedSentences, {
      claimsById,
      allowedNames: [
        activeMatch.person.name,
        activeMatch.person.name.split(/\s+/)[0],
        activeMatch.startup.name,
        profile.name || "Candidate",
      ],
    });
    await saveDraft({
      ...activeDraft,
      sentences: checked.sentences,
      version: activeDraft.version + 1,
      updated_at: new Date().toISOString(),
    });
    setEditingSentenceId(null);
  };

  const handleDeleteSentence = async (sentenceId: string) => {
    if (!activeDraft) return;
    const remaining = activeDraft.sentences.filter((s) => s.id !== sentenceId);
    await saveDraft({
      ...activeDraft,
      sentences: remaining,
      version: activeDraft.version + 1,
      updated_at: new Date().toISOString(),
    });
  };

  const allGrounded = activeDraft ? activeDraft.sentences.every((s) => s.grounded) : false;
  const wordCount = activeDraft
    ? activeDraft.sentences
        .map((s) => s.text)
        .join(" ")
        .trim()
        .split(/\s+/).length
    : 0;

  const fullEmailBody = activeDraft
    ? activeDraft.sentences.map((s) => s.text).join("\n\n")
    : "";

  const handleApproveDraft = useCallback(async () => {
    if (!activeMatch || !activeDraft || !allGrounded) return;
    await saveDraft({
      ...activeDraft,
      confirmed_address: confirmedAddress ? activeMatch.email?.address : undefined,
    });
    await upsertOutreach(activeMatch.person.id, activeDraft.id, "Drafted");
    setSendFeedback({
      kind: "ok",
      message: `Approved and saved to Tracker (Drafted) for ${activeMatch.person.name}.`,
    });
  }, [activeMatch, activeDraft, allGrounded, confirmedAddress, saveDraft, upsertOutreach]);

  const handleSendTestToMe = useCallback(async () => {
    if (!activeMatch || !activeDraft) return;
    if (!allGrounded) {
      setSendFeedback({
        kind: "error",
        message: "Blocked: fix or delete ungrounded sentences before sending.",
      });
      return;
    }

    const assignmentMode = isAssignmentModeEnabled();
    const target = selfTestEmail.trim();
    const safety = validateRecipientForAssignmentMode(target, target, assignmentMode);
    if (!safety.allowed) {
      setSendFeedback({ kind: "error", message: safety.reason || "Blocked by safety rule." });
      return;
    }

    await saveDraft({
      ...activeDraft,
      confirmed_address: confirmedAddress ? activeMatch.email?.address : undefined,
    });

    const endpoint = process.env.NEXT_PUBLIC_TEST_SEND_ENDPOINT;
    if (endpoint) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to: target,
            subject: activeDraft.subject,
            text: fullEmailBody,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          await upsertOutreach(activeMatch.person.id, activeDraft.id, "Test-sent");
          setSendFeedback({
            kind: "ok",
            message: `Test email sent to ${target} via SMTP sandbox! Logged to Tracker.`,
            previewUrl: data.previewUrl || null,
          });
          return;
        }
      } catch {
        // Local bridge not running; fall through to local sandbox receipt
      }
    }

    await upsertOutreach(activeMatch.person.id, activeDraft.id, "Test-sent");
    setSendFeedback({
      kind: "ok",
      message: `Test-send logged locally for ${target} (ASSIGNMENT_MODE=true). Start "npm run test-send:server" for live Ethereal/Mailpit SMTP delivery.`,
    });
  }, [
    activeMatch,
    activeDraft,
    allGrounded,
    selfTestEmail,
    fullEmailBody,
    confirmedAddress,
    saveDraft,
    upsertOutreach,
  ]);

  // Keyboard review flow: J/K, E, A, T (Section 12)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "j") {
        setSelectedIndex((i) => Math.min(ranked.length - 1, i + 1));
      } else if (e.key.toLowerCase() === "k") {
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === "e" && activeDraft?.sentences[0]) {
        e.preventDefault();
        const target =
          activeDraft.sentences.find((s) => s.id === hoveredSentenceId) ||
          activeDraft.sentences[0];
        setEditingSentenceId(target.id);
        setEditingText(target.text);
      } else if (e.key.toLowerCase() === "a") {
        handleApproveDraft();
      } else if (e.key.toLowerCase() === "t") {
        handleSendTestToMe();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    ranked.length,
    activeDraft,
    hoveredSentenceId,
    handleApproveDraft,
    handleSendTestToMe,
  ]);

  if (bundleLoading) {
    return (
      <div className="rounded-xl border border-[#dfe5ee] bg-white p-10 text-center text-sm text-[#4a5568]">
        Loading review workspace...
      </div>
    );
  }

  if (!bundle || !activeMatch || !activeDraft) {
    return (
      <div className="rounded-xl border border-[#dfe5ee] bg-white p-8 space-y-3">
        <p className="text-sm font-medium text-[#141a24]">No matches available to draft yet.</p>
        <Link href="/onboard" className="text-xs font-semibold text-[#1e3a5f] hover:underline">
          ← Add your CV first
        </Link>
      </div>
    );
  }

  const activeSentence =
    activeDraft.sentences.find((s) => s.id === hoveredSentenceId) ||
    activeDraft.sentences[0] ||
    null;
  const activeReceiptClaims = activeSentence
    ? activeSentence.claim_ids.map((id) => claimsById[id]).filter(Boolean)
    : [];

  const assignmentMode = isAssignmentModeEnabled();
  const mailtoHref = `mailto:${encodeURIComponent(
    assignmentMode ? selfTestEmail || "you@example.com" : activeMatch.email?.address || ""
  )}?subject=${encodeURIComponent(activeDraft.subject)}&body=${encodeURIComponent(fullEmailBody)}`;

  return (
    <div className="space-y-6">
      {/* Top bar: Back to People + Generation Queue + Keyboard legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Link
            href="/matches"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4a5568] hover:text-[#141a24]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to People
          </Link>
          <span className="text-xs text-[#718096]">
            Founder {selectedIndex + 1} of {ranked.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
              disabled={selectedIndex === 0}
              className="px-2 py-1 rounded border border-[#dfe5ee] bg-white text-xs disabled:opacity-40 cursor-pointer"
            >
              Prev (K)
            </button>
            <button
              type="button"
              onClick={() => setSelectedIndex((i) => Math.min(ranked.length - 1, i + 1))}
              disabled={selectedIndex >= ranked.length - 1}
              className="px-2 py-1 rounded border border-[#dfe5ee] bg-white text-xs disabled:opacity-40 cursor-pointer"
            >
              Next (J)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {queueProgress.active ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#e8eef6] text-[#1e3a5f] text-xs font-medium">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Generating {queueProgress.done}/{queueProgress.total}...
              <button
                type="button"
                onClick={() => {
                  setCancelledQueue(true);
                  setQueueProgress({ active: false, done: 0, total: 0 });
                }}
                className="underline ml-1 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleBatchGenerateTop5}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dfe5ee] bg-white text-xs font-medium text-[#141a24] hover:bg-[#eef2f6] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#1e3a5f]" />
              Pre-generate top 5 drafts
            </button>
          )}
          <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-[#718096] px-2">
            <Keyboard className="w-3.5 h-3.5" />
            J/K switch · E edit · A approve · T test-send
          </span>
        </div>
      </div>

      {/* Main 2-column review studio + Receipts Rail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Draft Composer & Grounding Checker */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-[#dfe5ee] bg-white p-6 space-y-5">
            {/* Target header */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#dfe5ee]">
              <div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/person/${activeMatch.person.id}`}
                    className="font-editorial text-2xl text-[#141a24] hover:text-[#1e3a5f] hover:underline"
                  >
                    {activeMatch.person.name}
                  </Link>
                  <span className="px-2 py-0.5 rounded-full bg-[#e8eef6] text-[#1e3a5f] text-xs font-semibold">
                    Score {activeMatch.score}
                  </span>
                </div>
                <p className="text-xs text-[#4a5568] mt-0.5">
                  {activeMatch.person.role} · {activeMatch.startup.name} ({activeMatch.startup.city})
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                {outreach[activeMatch.person.id] && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium">
                    Status: {outreach[activeMatch.person.id].status}
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-full bg-[#eef2f6] text-[#4a5568]">
                  {wordCount} words {wordCount <= 110 ? "✓" : "(trim to ≤110)"}
                </span>
              </div>
            </div>

            {/* Tone & Ask Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="block text-[#718096] font-medium mb-1">
                  Tone (swaps phrasing, never facts)
                </span>
                <div className="flex rounded-lg border border-[#dfe5ee] overflow-hidden">
                  {(["formal", "balanced", "casual"] as DraftTone[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => regenerateDraft({ tone: t })}
                      className={`flex-1 py-1.5 capitalize font-medium cursor-pointer ${
                        activeDraft.tone === t
                          ? "bg-[#1e3a5f] text-white"
                          : "bg-white text-[#4a5568] hover:bg-[#f5f7fa]"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[#718096] font-medium mb-1">Ask type</span>
                <div className="flex rounded-lg border border-[#dfe5ee] overflow-hidden">
                  {(
                    [
                      ["chat", "15m Chat"],
                      ["micro_proof", "Micro-proof"],
                      ["referral", "Referral"],
                    ] as Array<[AskType, string]>
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => regenerateDraft({ askType: val })}
                      className={`flex-1 py-1.5 font-medium cursor-pointer ${
                        activeDraft.ask_type === val
                          ? "bg-[#1e3a5f] text-white"
                          : "bg-white text-[#4a5568] hover:bg-[#f5f7fa]"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Subject Line Options */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#4a5568]">Subject line</span>
                <div className="flex gap-2">
                  {activeDraft.subject_options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => saveDraft({ ...activeDraft, subject: opt })}
                      className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                        activeDraft.subject === opt
                          ? "border-[#1e3a5f] bg-[#e8eef6] text-[#1e3a5f]"
                          : "border-[#dfe5ee] text-[#4a5568]"
                      }`}
                    >
                      Option {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={activeDraft.subject}
                onChange={(e) => saveDraft({ ...activeDraft, subject: e.target.value })}
                className="w-full rounded-lg border border-[#dfe5ee] px-3 py-2 text-sm font-medium bg-[#fcfcfd]"
              />
            </div>

            {/* Grounding Status Banner */}
            {allGrounded ? (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  All {activeDraft.sentences.length} sentences verified against claim receipts.
                </span>
                <span className="text-[11px] text-emerald-700">Hover any line → inspect receipts</span>
              </div>
            ) : (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-900 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                  Grounding checker blocked unverified text. Edit, delete, or revert below.
                </span>
                <button
                  type="button"
                  onClick={() => regenerateDraft()}
                  className="shrink-0 underline font-semibold cursor-pointer"
                >
                  Revert to grounded template
                </button>
              </div>
            )}

            {/* Sentence-by-sentence editor with hover receipts */}
            <div className="space-y-2.5">
              {activeDraft.sentences.map((s) => {
                const isHovered = hoveredSentenceId === s.id;
                const isEditing = editingSentenceId === s.id;
                return (
                  <div
                    key={s.id}
                    onMouseEnter={() => setHoveredSentenceId(s.id)}
                    onClick={() => setHoveredSentenceId(s.id)}
                    className={`rounded-lg border p-3 transition-colors ${
                      !s.grounded
                        ? "border-red-300 bg-red-50/70"
                        : isHovered
                        ? "border-[#1e3a5f] bg-[#e8eef6]/50"
                        : "border-[#dfe5ee] bg-[#fcfcfd]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#718096]">
                        {s.slot} · {s.claim_ids.length} receipt{s.claim_ids.length === 1 ? "" : "s"}
                      </span>
                      <div className="flex items-center gap-2 text-xs">
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingSentenceId(s.id);
                              setEditingText(s.text);
                            }}
                            className="text-[#1e3a5f] hover:underline cursor-pointer text-[11px]"
                          >
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteSentence(s.id);
                          }}
                          title="Delete sentence"
                          className="text-[#718096] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="w-full rounded border border-[#1e3a5f] bg-white p-2 text-sm"
                        />
                        <div className="flex gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => handleSaveSentenceEdit(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1e3a5f] text-white cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> Check & save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSentenceId(null)}
                            className="px-2.5 py-1 rounded border border-[#dfe5ee] bg-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-[#141a24] leading-relaxed">{s.text}</p>
                    )}

                    {!s.grounded && s.violations && s.violations.length > 0 && (
                      <ul className="mt-2 space-y-0.5 text-[11px] text-red-700 list-disc pl-4">
                        {s.violations.map((v, i) => (
                          <li key={i}>{v}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Attach CV chip + Schedule send (Section 22.2) */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#dfe5ee] text-xs">
              <button
                type="button"
                onClick={() => saveDraft({ ...activeDraft, attach_cv: !activeDraft.attach_cv })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border cursor-pointer ${
                  activeDraft.attach_cv
                    ? "border-[#1e3a5f] bg-[#e8eef6] text-[#1e3a5f] font-medium"
                    : "border-[#dfe5ee] bg-white text-[#718096]"
                }`}
              >
                <Paperclip className="w-3.5 h-3.5" />
                {activeDraft.attach_cv
                  ? `CV attached: ${profile.cv_filename || "profile_cv.pdf"}`
                  : "Attach CV"}
              </button>

              <div className="flex items-center gap-2">
                <CalendarClock className="w-3.5 h-3.5 text-[#718096]" />
                <select
                  value={
                    activeDraft.scheduled_for
                      ? `${activeDraft.scheduled_for.day}|${activeDraft.scheduled_for.window}`
                      : ""
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      saveDraft({ ...activeDraft, scheduled_for: undefined });
                    } else {
                      const [day, window] = val.split("|");
                      saveDraft({ ...activeDraft, scheduled_for: { day, window } });
                    }
                  }}
                  className="rounded-lg border border-[#dfe5ee] px-2.5 py-1.5 text-xs bg-[#fcfcfd]"
                >
                  <option value="">Schedule send (optional)</option>
                  <option value="Tue|09:30–11:00 IST">Tue 09:30–11:00 IST</option>
                  <option value="Wed|10:00–12:00 IST">Wed 10:00–12:00 IST</option>
                  <option value="Thu|17:00–18:30 IST">Thu 17:00–18:30 IST</option>
                </select>
              </div>
            </div>
          </div>

          {/* Mandatory Confirm Address + Test-Send Card (Section 7, 10, 22.2) */}
          <div className="rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg text-[#141a24]">
                Confirm address & test-send
              </h2>
              {assignmentMode && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  ASSIGNMENT_MODE=true
                </span>
              )}
            </div>

            <div className="rounded-lg bg-[#f5f7fa] border border-[#dfe5ee] p-3 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[#718096]">Founder candidate: </span>
                  <code className="font-semibold text-[#141a24]">
                    {activeMatch.email?.address || "No candidate"}
                  </code>
                </div>
                {activeMatch.email && (
                  <span className="px-2 py-0.5 rounded bg-white border border-[#dfe5ee] text-[11px]">
                    status: <strong>{activeMatch.email.status}</strong> · method:{" "}
                    <strong>{activeMatch.email.method}</strong> · mx:{" "}
                    {activeMatch.email.checks.mx ? "pass" : "none"}
                  </span>
                )}
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-[#141a24]">
                <input
                  type="checkbox"
                  checked={confirmedAddress}
                  onChange={(e) => setConfirmedAddress(e.target.checked)}
                />
                <span>
                  I reviewed the verification method & status (no certainty claimed where MX tarpits).
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-7">
                <label className="block text-xs font-medium text-[#4a5568] mb-1">
                  Your own email for safe &ldquo;Send test to me&rdquo;
                </label>
                <input
                  type="email"
                  value={selfTestEmail}
                  onChange={(e) => setSelfTestEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#dfe5ee] px-3 py-2 text-sm bg-[#fcfcfd]"
                />
              </div>
              <div className="sm:col-span-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!allGrounded || !confirmedAddress}
                  onClick={handleSendTestToMe}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e3a5f] text-white text-xs font-medium hover:bg-[#162d4a] disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send test to me (T)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <button
                type="button"
                disabled={!allGrounded}
                onClick={handleApproveDraft}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dfe5ee] bg-white font-medium hover:bg-[#eef2f6] disabled:opacity-40 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                Save to Tracker (A)
              </button>

              <a
                href={allGrounded ? mailtoHref : undefined}
                onClick={() => {
                  if (allGrounded) {
                    upsertOutreach(activeMatch.person.id, activeDraft.id, "Drafted");
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dfe5ee] bg-white font-medium ${
                  allGrounded ? "hover:bg-[#eef2f6]" : "opacity-40 pointer-events-none"
                }`}
              >
                <Mail className="w-3.5 h-3.5 text-[#1e3a5f]" />
                Open in mail app
              </a>

              <button
                type="button"
                disabled={!allGrounded}
                onClick={() => {
                  navigator.clipboard.writeText(`Subject: ${activeDraft.subject}\n\n${fullEmailBody}`);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dfe5ee] bg-white font-medium hover:bg-[#eef2f6] disabled:opacity-40 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>

            {sendFeedback && (
              <div
                className={`rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                  sendFeedback.kind === "ok"
                    ? "bg-emerald-50 border border-emerald-200 text-emerald-900"
                    : "bg-red-50 border border-red-200 text-red-900"
                }`}
              >
                {sendFeedback.kind === "ok" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <div>{sendFeedback.message}</div>
                  {sendFeedback.previewUrl && (
                    <a
                      href={sendFeedback.previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 underline font-semibold mt-1"
                    >
                      Open Ethereal preview <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Signature Receipts Rail (Section 12) */}
        <div className="lg:col-span-5 rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-xl text-[#141a24]">Receipts rail</h2>
              <p className="text-xs text-[#4a5568]">
                Every sentence on the left lights up its factual backing here.
              </p>
            </div>
            <FileText className="w-4 h-4 text-[#1e3a5f]" />
          </div>

          {activeSentence ? (
            <div className="space-y-3">
              <div className="rounded-lg bg-[#f5f7fa] border border-[#dfe5ee] p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#1e3a5f]">
                  Inspecting {activeSentence.slot} sentence
                </div>
                <p className="text-xs text-[#141a24] mt-1 italic">
                  &ldquo;{activeSentence.text}&rdquo;
                </p>
              </div>

              <div className="space-y-2">
                {activeReceiptClaims.length > 0 ? (
                  activeReceiptClaims.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-[10px] font-semibold uppercase text-emerald-800">
                          {c.subject_type} · {c.kind}
                        </span>
                        <span className="text-[11px] text-[#4a5568]">
                          conf {Math.round(c.confidence * 100)}%
                        </span>
                      </div>
                      <div className="font-medium text-[#141a24]">{c.value}</div>
                      <div className="text-[11px] text-[#718096] truncate">
                        Source: {c.source_url} · {c.observed_at.slice(0, 10)}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    No valid claims attached to this sentence — sending is blocked.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#718096]">Hover or click a sentence to inspect its receipts.</p>
          )}

          {/* Available claims quick reference */}
          <div className="pt-3 border-t border-[#dfe5ee] space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
              Available user & target claims ({userClaims.length + targetClaims.length})
            </div>
            <div className="flex flex-wrap gap-1 max-h-48 overflow-y-auto">
              {[...userClaims, ...targetClaims].slice(0, 24).map((c) => {
                const isLit = activeSentence?.claim_ids.includes(c.id);
                return (
                  <span
                    key={c.id}
                    className={`px-2 py-0.5 rounded text-[11px] border transition-colors ${
                      isLit
                        ? "border-emerald-500 bg-emerald-100 text-emerald-950 font-semibold"
                        : "border-[#dfe5ee] bg-[#f8fafc] text-[#4a5568]"
                    }`}
                  >
                    {c.value.slice(0, 32)}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DraftPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-[#dfe5ee] bg-white p-10 text-center text-sm text-[#4a5568]">
          Loading Draft Studio...
        </div>
      }
    >
      <DraftStudioInner />
    </Suspense>
  );
}
