"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  FileUp,
  Lock,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Unlock,
} from "lucide-react";
import {
  extractUserClaims,
  SAMPLE_ANSWERS,
  SAMPLE_STUDENT_CV,
} from "@/lib/extract/extractClaims";
import { parseCvFile } from "@/lib/extract/parseFile";
import { useWarmpathStore } from "@/lib/store/useWarmpathStore";
import type { Claim, ClaimKind, UserIntent } from "@/lib/types";

const INTENTS: Array<{ value: UserIntent; label: string; hint: string }> = [
  { value: "internship", label: "Internship", hint: "Small teams, high learning slope" },
  { value: "full-time", label: "Full-time", hint: "Early-career builder roles" },
  { value: "advice", label: "Advice", hint: "15-min founder perspective" },
  { value: "collab", label: "Collab / Micro-proof", hint: "Share a teardown or PR" },
];

const KIND_LABELS: Record<ClaimKind, string> = {
  education: "College / School",
  employer: "Company / Intern",
  stack: "Tech Stack",
  skill: "Skill",
  city: "City",
  shipped: "Shipped",
  interest: "Domain",
  writes_about: "Topic",
};

export default function OnboardPage() {
  const router = useRouter();
  const profile = useWarmpathStore((s) => s.profile);
  const userClaims = useWarmpathStore((s) => s.userClaims);
  const setProfile = useWarmpathStore((s) => s.setProfile);
  const setUserClaims = useWarmpathStore((s) => s.setUserClaims);
  const addUserClaim = useWarmpathStore((s) => s.addUserClaim);
  const updateUserClaim = useWarmpathStore((s) => s.updateUserClaim);
  const removeUserClaim = useWarmpathStore((s) => s.removeUserClaim);
  const lockClaims = useWarmpathStore((s) => s.lockClaims);
  const resetLocalData = useWarmpathStore((s) => s.resetLocalData);

  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [newClaimKind, setNewClaimKind] = useState<ClaimKind>("skill");
  const [newClaimValue, setNewClaimValue] = useState("");

  async function recomputeClaims(
    nextCvText: string,
    nextAnswers: typeof profile.answers
  ) {
    const extracted = extractUserClaims({
      cvText: nextCvText,
      answers: nextAnswers,
    });
    await setUserClaims(extracted);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setParseError(null);
    try {
      const text = await parseCvFile(file);
      await setProfile({ cv_filename: file.name, cv_text: text, locked: false });
      await recomputeClaims(text, profile.answers);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Could not parse CV file.");
    } finally {
      setParsing(false);
    }
  }

  async function handleAnswerChange(
    field: keyof typeof profile.answers,
    value: string
  ) {
    const nextAnswers = { ...profile.answers, [field]: value };
    await setProfile({ answers: nextAnswers, locked: false });
    await recomputeClaims(profile.cv_text || "", nextAnswers);
  }

  async function loadSampleProfile() {
    setParseError(null);
    await setProfile({
      name: "Aarav Sharma",
      email: profile.email || "aarav@example.com",
      cv_filename: "aarav_sharma_cv.txt (sample)",
      cv_text: SAMPLE_STUDENT_CV,
      answers: SAMPLE_ANSWERS,
      intent: "internship",
      locked: false,
    });
    await recomputeClaims(SAMPLE_STUDENT_CV, SAMPLE_ANSWERS);
  }

  async function handleAddCustomClaim(e: React.FormEvent) {
    e.preventDefault();
    const val = newClaimValue.trim();
    if (!val) return;
    const claim: Claim = {
      id: `u_custom_${Date.now()}`,
      subject_type: "user",
      subject_id: "user_me",
      kind: newClaimKind,
      value: val,
      source_url: "answers",
      observed_at: new Date().toISOString(),
      confidence: 1.0,
    };
    await addUserClaim(claim);
    setNewClaimValue("");
  }

  async function handleLockAndContinue() {
    if (!profile.name.trim()) {
      await setProfile({ name: "Candidate" });
    }
    await lockClaims(true);
    router.push("/matches");
  }

  const cvClaims = userClaims.filter((c) => c.source_url === "cv");
  const answerClaims = userClaims.filter((c) => c.source_url !== "cv");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl text-[#141a24]">
            1. Add your background
          </h1>
          <p className="text-sm text-[#4a5568] mt-1">
            Drop your CV and answer three short questions. Everything parses locally in your
            browser and becomes editable factual chips.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadSampleProfile}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#e8eef6] text-[#1e3a5f] text-xs font-semibold hover:bg-[#dce6f3] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Load sample student CV
          </button>
          {userClaims.length > 0 && (
            <button
              type="button"
              onClick={() => resetLocalData()}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#dfe5ee] bg-white text-xs text-[#4a5568] hover:bg-[#eef2f6] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Side-by-side layout (Section 22.2) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Upload + 3 Questions + Intent */}
        <div className="lg:col-span-7 space-y-5">
          {/* Identity & Self-test email */}
          <div className="rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#4a5568] mb-1">
                  Your name (used in sign-offs)
                </label>
                <input
                  type="text"
                  value={profile.name}
                  onChange={(e) => setProfile({ name: e.target.value })}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full rounded-lg border border-[#dfe5ee] px-3 py-2 text-sm bg-[#fcfcfd] focus:outline-none focus:border-[#1e3a5f]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4a5568] mb-1">
                  Your email (for safe self test-send)
                </label>
                <input
                  type="email"
                  value={profile.email}
                  onChange={(e) => setProfile({ email: e.target.value })}
                  placeholder="you@college.ac.in"
                  className="w-full rounded-lg border border-[#dfe5ee] px-3 py-2 text-sm bg-[#fcfcfd] focus:outline-none focus:border-[#1e3a5f]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4a5568] mb-2">
                What are you looking for?
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {INTENTS.map((item) => {
                  const selected = profile.intent === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setProfile({ intent: item.value })}
                      className={`text-left rounded-lg border p-2.5 transition-colors cursor-pointer ${
                        selected
                          ? "border-[#1e3a5f] bg-[#e8eef6] text-[#1e3a5f]"
                          : "border-[#dfe5ee] bg-white text-[#4a5568] hover:bg-[#f5f7fa]"
                      }`}
                    >
                      <div className="text-xs font-semibold">{item.label}</div>
                      <div className="text-[11px] opacity-80 mt-0.5 leading-tight">
                        {item.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* CV Upload */}
          <div className="rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#141a24]">
                Resume / CV (PDF, DOCX, or TXT)
              </span>
              {profile.cv_filename && (
                <span className="text-xs text-emerald-700 font-medium">
                  Loaded: {profile.cv_filename}
                </span>
              )}
            </div>

            <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#cbd5e1] rounded-xl p-6 bg-[#f8fafc] hover:bg-[#eef2f6] transition-colors cursor-pointer">
              <FileUp className="w-6 h-6 text-[#1e3a5f] mb-2" />
              <span className="text-sm font-medium text-[#141a24]">
                {parsing ? "Parsing CV in browser..." : "Drop PDF / DOCX here or click to browse"}
              </span>
              <span className="text-xs text-[#718096] mt-1">
                Zero upload to any server · parsed locally with pdf.js & mammoth.js
              </span>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {parseError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                {parseError}
              </p>
            )}

            <details className="text-xs text-[#4a5568]">
              <summary className="cursor-pointer font-medium hover:text-[#141a24]">
                Or paste plain CV text directly
              </summary>
              <textarea
                rows={4}
                value={profile.cv_text || ""}
                onChange={async (e) => {
                  const val = e.target.value;
                  await setProfile({ cv_text: val, cv_filename: "pasted-cv.txt", locked: false });
                  await recomputeClaims(val, profile.answers);
                }}
                placeholder="Paste key lines from your CV..."
                className="mt-2 w-full rounded-lg border border-[#dfe5ee] p-2.5 text-xs bg-[#fcfcfd]"
              />
            </details>
          </div>

          {/* 3 Indian startup questions (Section 22.3) */}
          <div className="rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#141a24]">
              Three quick questions (for real personal connections)
            </h2>

            <div>
              <label className="block text-xs font-medium text-[#4a5568] mb-1">
                1. Where did you grow up, and which school or college did you attend?
              </label>
              <input
                type="text"
                value={profile.answers.hometown_school}
                onChange={(e) => handleAnswerChange("hometown_school", e.target.value)}
                placeholder="City, school, college, branch, batch year..."
                className="w-full rounded-lg border border-[#dfe5ee] px-3 py-2 text-sm bg-[#fcfcfd] focus:outline-none focus:border-[#1e3a5f]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4a5568] mb-1">
                2. What do you spend real time on outside classes or work?
              </label>
              <input
                type="text"
                value={profile.answers.outside_work}
                onChange={(e) => handleAnswerChange("outside_work", e.target.value)}
                placeholder="Hackathons, open source, clubs, sports, side projects, writing..."
                className="w-full rounded-lg border border-[#dfe5ee] px-3 py-2 text-sm bg-[#fcfcfd] focus:outline-none focus:border-[#1e3a5f]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4a5568] mb-1">
                3. What do you want to build or learn at a startup, and in which domain?
              </label>
              <input
                type="text"
                value={profile.answers.goal_domain}
                onChange={(e) => handleAnswerChange("goal_domain", e.target.value)}
                placeholder="e.g. Fintech rails, devtools, Indic AI, observability..."
                className="w-full rounded-lg border border-[#dfe5ee] px-3 py-2 text-sm bg-[#fcfcfd] focus:outline-none focus:border-[#1e3a5f]"
              />
            </div>
          </div>
        </div>

        {/* Right: Live "What Warmpath read" panel (Section 22.2) */}
        <div className="lg:col-span-5 rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-xl text-[#141a24]">
                What Warmpath read
              </h2>
              <p className="text-xs text-[#4a5568]">
                Click any chip to edit or delete. Only these facts can enter your emails.
              </p>
            </div>
            <button
              type="button"
              onClick={() => lockClaims(!profile.locked)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                profile.locked
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-[#eef2f6] text-[#4a5568]"
              }`}
            >
              {profile.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              {profile.locked ? "Locked" : "Editable"}
            </button>
          </div>

          {userClaims.length === 0 ? (
            <div className="rounded-lg bg-[#f5f7fa] border border-dashed border-[#cbd5e1] p-6 text-center space-y-2">
              <p className="text-sm font-medium text-[#141a24]">No claims extracted yet</p>
              <p className="text-xs text-[#4a5568]">
                Upload a PDF/DOCX, type answers on the left, or click{" "}
                <strong>Load sample student CV</strong> to test immediately.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* From CV */}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#718096] mb-2">
                  From your CV ({cvClaims.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {cvClaims.map((c) => (
                    <ClaimChip
                      key={c.id}
                      claim={c}
                      editing={editingId === c.id}
                      editingText={editingText}
                      onStartEdit={() => {
                        setEditingId(c.id);
                        setEditingText(c.value);
                      }}
                      onChangeText={setEditingText}
                      onSaveEdit={async () => {
                        if (editingText.trim()) await updateUserClaim(c.id, editingText.trim());
                        setEditingId(null);
                      }}
                      onDelete={() => removeUserClaim(c.id)}
                    />
                  ))}
                  {cvClaims.length === 0 && (
                    <span className="text-xs text-[#718096]">No CV uploaded yet.</span>
                  )}
                </div>
              </div>

              {/* From answers */}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#718096] mb-2">
                  From your answers ({answerClaims.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {answerClaims.map((c) => (
                    <ClaimChip
                      key={c.id}
                      claim={c}
                      editing={editingId === c.id}
                      editingText={editingText}
                      onStartEdit={() => {
                        setEditingId(c.id);
                        setEditingText(c.value);
                      }}
                      onChangeText={setEditingText}
                      onSaveEdit={async () => {
                        if (editingText.trim()) await updateUserClaim(c.id, editingText.trim());
                        setEditingId(null);
                      }}
                      onDelete={() => removeUserClaim(c.id)}
                    />
                  ))}
                  {answerClaims.length === 0 && (
                    <span className="text-xs text-[#718096]">Answer questions on the left to add personal context.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Add custom claim */}
          <form onSubmit={handleAddCustomClaim} className="pt-3 border-t border-[#dfe5ee] flex gap-2">
            <select
              value={newClaimKind}
              onChange={(e) => setNewClaimKind(e.target.value as ClaimKind)}
              className="rounded-lg border border-[#dfe5ee] px-2 py-1.5 text-xs bg-[#fcfcfd]"
            >
              {Object.entries(KIND_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newClaimValue}
              onChange={(e) => setNewClaimValue(e.target.value)}
              placeholder="Add custom fact..."
              className="flex-1 rounded-lg border border-[#dfe5ee] px-2.5 py-1.5 text-xs bg-[#fcfcfd]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#eef2f6] text-[#141a24] text-xs font-medium hover:bg-[#dfe5ee] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>

          <button
            type="button"
            disabled={userClaims.length === 0}
            onClick={handleLockAndContinue}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1e3a5f] text-white text-sm font-medium hover:bg-[#162d4a] disabled:opacity-40 transition-colors cursor-pointer"
          >
            Lock claim set & rank founders
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function ClaimChip({
  claim,
  editing,
  editingText,
  onStartEdit,
  onChangeText,
  onSaveEdit,
  onDelete,
}: {
  claim: Claim;
  editing: boolean;
  editingText: string;
  onStartEdit: () => void;
  onChangeText: (v: string) => void;
  onSaveEdit: () => void;
  onDelete: () => void;
}) {
  if (editing) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#1e3a5f] bg-[#e8eef6] text-xs">
        <input
          autoFocus
          value={editingText}
          onChange={(e) => onChangeText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSaveEdit()}
          className="bg-white rounded px-1.5 py-0.5 text-xs w-40 border border-[#dfe5ee]"
        />
        <button type="button" onClick={onSaveEdit} className="text-emerald-700 cursor-pointer">
          <Check className="w-3.5 h-3.5" />
        </button>
      </span>
    );
  }

  return (
    <span className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#dfe5ee] bg-[#f8fafc] text-xs text-[#141a24] hover:border-[#1e3a5f]">
      <button
        type="button"
        onClick={onStartEdit}
        title="Click to edit"
        className="text-left cursor-pointer"
      >
        <span className="text-[10px] font-semibold uppercase text-[#1e3a5f] mr-1">
          {claim.kind}
        </span>
        {claim.value}
      </button>
      <span className="text-[10px] text-[#718096]">({claim.source_url})</span>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Remove ${claim.value}`}
        className="text-[#718096] hover:text-red-600 cursor-pointer"
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </span>
  );
}
