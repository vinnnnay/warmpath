"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Calendar,
  Download,
  FileSpreadsheet,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
} from "lucide-react";
import { fillUserTemplate, generateFollowUpNudge } from "@/lib/draft/drafter";
import { buildTrackerCsv } from "@/lib/store/exportCsv";
import { buildChatIcs } from "@/lib/store/ics";
import { useWarmpathStore } from "@/lib/store/useWarmpathStore";
import type { Outreach, OutreachStatus, UserTemplate } from "@/lib/types";

const STAGES: OutreachStatus[] = [
  "Drafted",
  "Test-sent",
  "Sent",
  "Replied",
  "Chat booked",
  "Meeting",
  "Closed",
];

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function TrackPage() {
  const bundle = useWarmpathStore((s) => s.bundle);
  const profile = useWarmpathStore((s) => s.profile);
  const userClaims = useWarmpathStore((s) => s.userClaims);
  const drafts = useWarmpathStore((s) => s.drafts);
  const outreach = useWarmpathStore((s) => s.outreach);
  const templates = useWarmpathStore((s) => s.templates);
  const upsertOutreach = useWarmpathStore((s) => s.upsertOutreach);
  const saveTemplate = useWarmpathStore((s) => s.saveTemplate);

  const [dateRange, setDateRange] = useState<"all" | "7d" | "30d">("all");
  const [nudgeModalPersonId, setNudgeModalPersonId] = useState<string | null>(null);
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [activeTplKind, setActiveTplKind] = useState<UserTemplate["kind"]>("outreach");

  const peopleById = useMemo(
    () => new Map((bundle?.people || []).map((p) => [p.id, p])),
    [bundle]
  );
  const startupsById = useMemo(
    () => new Map((bundle?.startups || []).map((s) => [s.id, s])),
    [bundle]
  );

  const outreachList = useMemo(() => {
    const all = Object.values(outreach);
    if (dateRange === "all") return all;
    const days = dateRange === "7d" ? 7 : 30;
    const cutoff = Date.now() - days * 86400_000;
    return all.filter((o) => new Date(o.updated_at).getTime() >= cutoff);
  }, [outreach, dateRange]);

  // Funnel counts (Section 11 & 22.2)
  const funnel = useMemo(() => {
    const countOf = (st: OutreachStatus) =>
      outreachList.filter((o) => o.status === st).length;
    const total = outreachList.length;
    const sentOrFurther = outreachList.filter((o) =>
      ["Sent", "Replied", "Chat booked", "Meeting"].includes(o.status)
    ).length;
    const repliedOrFurther = outreachList.filter((o) =>
      ["Replied", "Chat booked", "Meeting"].includes(o.status)
    ).length;
    const chats = countOf("Chat booked") + countOf("Meeting");
    return { total, sentOrFurther, repliedOrFurther, chats };
  }, [outreachList]);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.kind === activeTplKind) || templates[0] || null,
    [templates, activeTplKind]
  );

  const nudgePreview = useMemo(() => {
    if (!nudgeModalPersonId || !bundle) return null;
    const p = peopleById.get(nudgeModalPersonId);
    const st = p ? startupsById.get(p.startup_id) : undefined;
    if (!p || !st) return null;
    const tClaims = bundle.claims.filter(
      (c) =>
        (c.subject_type === "person" && c.subject_id === p.id) ||
        (c.subject_type === "startup" && c.subject_id === st.id)
    );
    const existingDraft = drafts[p.id];
    const usedIds = existingDraft
      ? existingDraft.sentences.flatMap((s) => s.claim_ids)
      : [];
    return {
      person: p,
      startup: st,
      nudge: generateFollowUpNudge(
        p,
        st,
        usedIds,
        userClaims,
        tClaims,
        profile.name || "Candidate"
      ),
    };
  }, [nudgeModalPersonId, bundle, peopleById, startupsById, drafts, userClaims, profile.name]);

  const handleExportCsv = () => {
    const csv = buildTrackerCsv(outreachList, peopleById, startupsById);
    downloadBlob(`warmpath-tracker-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv");
  };

  const handleDownloadIcs = (item: Outreach) => {
    const p = peopleById.get(item.person_id);
    const st = p ? startupsById.get(p.startup_id) : undefined;
    if (!p || !st) return;
    const ics = buildChatIcs({
      personName: p.name,
      startupName: st.name,
      startIso: item.chat_at || new Date(Date.now() + 3 * 86400_000).toISOString(),
      notes: item.notes,
    });
    downloadBlob(`chat-${p.id}.ics`, ics, "text/calendar");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl text-[#141a24]">4. Outreach tracker</h1>
          <p className="text-sm text-[#4a5568] mt-1">
            Move cards across stages, log notes or reply snippets, download chat{" "}
            <code>.ics</code> invites, and draft 5–7 day nudges with fresh claims.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as "all" | "7d" | "30d")}
            className="rounded-lg border border-[#dfe5ee] bg-white px-3 py-2"
          >
            <option value="all">All dates</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>

          <button
            type="button"
            onClick={() => setShowTemplateEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#dfe5ee] bg-white font-medium hover:bg-[#eef2f6] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#1e3a5f]" />
            {showTemplateEditor ? "Hide templates" : "Your templates"}
          </button>

          <button
            type="button"
            disabled={outreachList.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e3a5f] text-white font-medium hover:bg-[#162d4a] disabled:opacity-40 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Funnel Counter Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total tracked", val: funnel.total },
          { label: "Sent (self-reported)", val: funnel.sentOrFurther },
          { label: "Replied", val: funnel.repliedOrFurther },
          { label: "Chats / Meetings", val: funnel.chats },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-[#dfe5ee] bg-white px-4 py-3"
          >
            <div className="text-xs text-[#718096]">{stat.label}</div>
            <div className="font-editorial text-2xl text-[#141a24] mt-0.5">{stat.val}</div>
          </div>
        ))}
      </div>

      {/* Own Templates Editor (Section 22.2) */}
      {showTemplateEditor && activeTemplate && (
        <div className="rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl text-[#141a24]">Your outreach templates</h2>
              <p className="text-xs text-[#4a5568]">
                Tokens like <code>{"{shared_ground}"}</code>, <code>{"{opener_claim}"}</code>, and{" "}
                <code>{"{user_proof}"}</code> are filled strictly from verified claims.
              </p>
            </div>
            <div className="flex gap-1.5 text-xs">
              {(["outreach", "thank_you", "follow_up"] as UserTemplate["kind"][]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setActiveTplKind(k)}
                  className={`px-3 py-1.5 rounded-lg capitalize font-medium cursor-pointer ${
                    activeTplKind === k
                      ? "bg-[#1e3a5f] text-white"
                      : "bg-[#eef2f6] text-[#4a5568]"
                  }`}
                >
                  {k.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2.5 text-xs">
              <input
                type="text"
                value={activeTemplate.subject}
                onChange={(e) =>
                  saveTemplate({ ...activeTemplate, subject: e.target.value })
                }
                className="w-full rounded-lg border border-[#dfe5ee] px-3 py-2 font-medium"
              />
              <textarea
                rows={4}
                value={activeTemplate.body}
                onChange={(e) =>
                  saveTemplate({ ...activeTemplate, body: e.target.value })
                }
                className="w-full rounded-lg border border-[#dfe5ee] p-3"
              />
            </div>

            <div className="rounded-lg bg-[#f5f7fa] border border-[#dfe5ee] p-3.5 text-xs space-y-1.5">
              <div className="font-semibold text-[#1e3a5f]">Live claim-filled preview</div>
              {(() => {
                const filled = fillUserTemplate(activeTemplate, {
                  founder_first_name: "Pranay",
                  startup_name: "SigNoz",
                  opener_claim: "OpenTelemetry-native observability on ClickHouse",
                  shared_ground: "We both studied at IIT Madras.",
                  user_proof:
                    userClaims.find((c) => c.kind === "shipped")?.value ||
                    "built a TypeScript trace viewer",
                  city: "Bengaluru",
                  user_name: profile.name || "Candidate",
                });
                return (
                  <>
                    <div className="font-medium text-[#141a24]">Subj: {filled.subject}</div>
                    <p className="text-[#4a5568] whitespace-pre-wrap leading-relaxed">
                      {filled.body}
                    </p>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {outreachList.length === 0 ? (
        <div className="rounded-xl border border-[#dfe5ee] bg-white p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[#141a24]">
            No outreach cards tracked yet.
          </p>
          <p className="text-xs text-[#4a5568]">
            Approve or test-send a draft in Review & Send, and it will appear automatically on this
            Kanban board.
          </p>
          <Link
            href="/draft"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1e3a5f] text-white text-xs font-medium hover:bg-[#162d4a]"
          >
            <Send className="w-3.5 h-3.5" />
            Open Review & Send
          </Link>
        </div>
      ) : (
        /* Kanban Board */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 items-start">
          {STAGES.map((stage) => {
            const cards = outreachList.filter((o) => o.status === stage);
            return (
              <div
                key={stage}
                className="rounded-xl border border-[#dfe5ee] bg-[#eef2f6]/70 p-3 space-y-2.5 min-h-[220px]"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[#141a24]">
                  <span>{stage}</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-[#4a5568] text-[11px]">
                    {cards.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {cards.map((card) => {
                    const person = peopleById.get(card.person_id);
                    const startup = person ? startupsById.get(person.startup_id) : undefined;
                    return (
                      <div
                        key={card.id}
                        className="rounded-lg border border-[#dfe5ee] bg-white p-3 space-y-2 text-xs shadow-2xs"
                      >
                        <div>
                          <Link
                            href={`/person/${card.person_id}`}
                            className="font-semibold text-[#141a24] hover:text-[#1e3a5f] hover:underline block"
                          >
                            {person?.name || card.person_id}
                          </Link>
                          <div className="text-[11px] text-[#4a5568]">
                            {startup?.name || ""} · {startup?.city || ""}
                          </div>
                        </div>

                        <select
                          value={card.status}
                          onChange={(e) =>
                            upsertOutreach(
                              card.person_id,
                              card.draft_id,
                              e.target.value as OutreachStatus
                            )
                          }
                          className="w-full rounded border border-[#dfe5ee] px-2 py-1 text-[11px] bg-[#fcfcfd]"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>

                        {card.followup_at && (
                          <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                            Follow-up: {card.followup_at}
                          </div>
                        )}

                        <textarea
                          rows={2}
                          value={card.notes}
                          onChange={(e) =>
                            upsertOutreach(card.person_id, card.draft_id, card.status, {
                              notes: e.target.value,
                            })
                          }
                          placeholder="Notes or pasted reply snippet..."
                          className="w-full rounded border border-[#dfe5ee] p-1.5 text-[11px] bg-[#fcfcfd]"
                        />

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setNudgeModalPersonId(card.person_id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#e8eef6] text-[#1e3a5f] text-[11px] font-medium hover:bg-[#dce6f3] cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            Nudge
                          </button>

                          {(card.status === "Chat booked" || card.status === "Meeting") && (
                            <button
                              type="button"
                              onClick={() => handleDownloadIcs(card)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium cursor-pointer"
                            >
                              <Calendar className="w-3 h-3" />
                              .ics
                            </button>
                          )}

                          {card.status === "Sent" && (
                            <button
                              type="button"
                              onClick={() =>
                                upsertOutreach(card.person_id, card.draft_id, "Replied")
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#dfe5ee] text-[11px] text-[#4a5568] hover:bg-[#f5f7fa] cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              Mark replied
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Nudge Preview Drawer */}
      {nudgePreview && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-xl border border-[#dfe5ee] bg-white p-6 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl text-[#141a24]">
                Follow-up nudge for {nudgePreview.person.name}
              </h3>
              <button
                type="button"
                onClick={() => setNudgeModalPersonId(null)}
                className="text-xs text-[#718096] hover:text-[#141a24] cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-[#4a5568]">
              Adds one <strong>new</strong> verified claim instead of repeating your first email.
            </p>
            <div className="rounded-lg bg-[#f5f7fa] border border-[#dfe5ee] p-4 space-y-2 text-xs">
              <div className="font-semibold text-[#141a24]">
                Subject: {nudgePreview.nudge.subject}
              </div>
              {nudgePreview.nudge.sentences.map((s) => (
                <p key={s.id} className="text-[#141a24]">
                  {s.text}{" "}
                  <span className="text-[10px] text-emerald-700">
                    [{s.claim_ids.join(", ")}]
                  </span>
                </p>
              ))}
            </div>
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  const body = nudgePreview.nudge.sentences.map((s) => s.text).join("\n\n");
                  navigator.clipboard.writeText(
                    `Subject: ${nudgePreview.nudge.subject}\n\n${body}`
                  );
                  setNudgeModalPersonId(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e3a5f] text-white font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Copy nudge
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
