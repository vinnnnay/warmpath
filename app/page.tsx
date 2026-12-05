"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CheckCircle2, FileText, ShieldAlert, Sparkles } from "lucide-react";
import { useWarmpathStore } from "@/lib/store/useWarmpathStore";

const MINI_DEMO_SENTENCES = [
  {
    id: "d1",
    text: "Hi Pranay, noticed SigNoz built an OpenTelemetry platform on ClickHouse.",
    receipts: [
      { id: "c_st", source: "signoz.io", value: "OpenTelemetry-native observability platform on ClickHouse" },
    ],
  },
  {
    id: "d2",
    text: "We both studied at IIT Madras and build in TypeScript.",
    receipts: [
      { id: "c_edu", source: "signoz.io + cv", value: "IIT Madras (shared background)" },
      { id: "c_ts", source: "cv + GitHub", value: "TypeScript" },
    ],
  },
  {
    id: "d3",
    text: "I built a trace diff viewer in Next.js during my Razorpay internship.",
    receipts: [
      { id: "c_proj", source: "cv", value: "Built trace diff viewer in Next.js; Intern at Razorpay" },
    ],
  },
];

export default function HomePage() {
  const bundle = useWarmpathStore((s) => s.bundle);
  const [hoveredId, setHoveredId] = useState<string>("d2");
  const activeDemo = MINI_DEMO_SENTENCES.find((s) => s.id === hoveredId) || MINI_DEMO_SENTENCES[0];

  return (
    <div className="space-y-12 py-4">
      {/* Hero */}
      <section className="max-w-3xl space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e8eef6] text-[#1e3a5f] text-xs font-medium">
          <Sparkles className="w-3.5 h-3.5" />
          Receipts-first cold email for Indian startups
        </div>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#141a24] leading-[1.12]">
          No sentence is sent unless it carries a verified receipt.
        </h1>
        <p className="text-lg text-[#4a5568] leading-relaxed">
          Generic cold-email tools guess facts and hallucinate flattery. Warmpath matches your CV
          against{" "}
          <span className="font-semibold text-[#141a24]">
            {bundle ? `${bundle.meta.counts.startups} hand-verified Indian startups` : "60–100 hand-verified Indian startups"}
          </span>
          , explains <em>what to say</em> with a Warm-path score, and blocks any ungrounded line
          deterministically.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link
            href="/onboard"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#1e3a5f] text-white text-sm font-medium hover:bg-[#162d4a] transition-colors"
          >
            Start with your CV
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/matches"
            className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-[#dfe5ee] bg-white text-[#141a24] text-sm font-medium hover:bg-[#eef2f6] transition-colors"
          >
            Explore founder pool
          </Link>
        </div>
      </section>

      {/* Three numbered steps with live mini-demos (Section 22.5) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Step 1 */}
        <div className="rounded-xl border border-[#dfe5ee] bg-white p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#1e3a5f]">
              Step 01 · Add background
            </span>
            <h2 className="font-editorial text-xl text-[#141a24]">
              CV + 3 Indian startup questions
            </h2>
            <p className="text-sm text-[#4a5568]">
              Parsed locally in your browser (PDF/DOCX). Every extracted college, employer, stack,
              and project becomes an editable claim chip.
            </p>
          </div>
          <div className="rounded-lg bg-[#f5f7fa] border border-[#dfe5ee] p-3.5 space-y-2">
            <div className="text-[11px] font-medium text-[#4a5568] flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#1e3a5f]" />
              What Warmpath read
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "IIT Madras", src: "cv" },
                { label: "Razorpay", src: "cv" },
                { label: "TypeScript", src: "cv" },
                { label: "Pune", src: "answers" },
              ].map((chip) => (
                <span
                  key={chip.label}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#dfe5ee] text-xs text-[#141a24]"
                >
                  {chip.label}
                  <span className="text-[10px] text-[#718096]">{chip.src}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Step 2 */}
        <div className="rounded-xl border border-[#dfe5ee] bg-white p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#1e3a5f]">
              Step 02 · Find people
            </span>
            <h2 className="font-editorial text-xl text-[#141a24]">
              Warm-path score & honest email status
            </h2>
            <p className="text-sm text-[#4a5568]">
              Ranked by shared ground, stack overlap, and rubric quality — with top-2 reasons and
              layered MX/published email confidence dots.
            </p>
          </div>
          <div className="rounded-lg bg-[#f5f7fa] border border-[#dfe5ee] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-[#141a24]">Pranay Prateek</div>
                <div className="text-[11px] text-[#4a5568]">Co-founder & CEO · SigNoz</div>
              </div>
              <span className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-[#1e3a5f] text-white text-xs font-semibold">
                86
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="px-2 py-0.5 rounded bg-[#e8eef6] text-[#1e3a5f]">
                Shared ground: IIT Madras
              </span>
              <span className="px-2 py-0.5 rounded bg-white border border-[#dfe5ee] text-[#4a5568]">
                +2
              </span>
              <span className="ml-auto inline-flex items-center gap-1 text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                MX + site
              </span>
            </div>
          </div>
        </div>

        {/* Step 3 */}
        <div className="rounded-xl border border-[#dfe5ee] bg-white p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#1e3a5f]">
              Step 03 · Review & send
            </span>
            <h2 className="font-editorial text-xl text-[#141a24]">
              Interactive receipts rail
            </h2>
            <p className="text-sm text-[#4a5568]">
              Hover any sentence below to inspect the exact claim receipts that justify it.
              Ungrounded claims or invented names are blocked.
            </p>
          </div>
          <div className="rounded-lg bg-[#f5f7fa] border border-[#dfe5ee] p-3.5 space-y-2">
            <div className="space-y-1 text-xs">
              {MINI_DEMO_SENTENCES.map((s) => (
                <div
                  key={s.id}
                  onMouseEnter={() => setHoveredId(s.id)}
                  onClick={() => setHoveredId(s.id)}
                  className={`cursor-pointer rounded px-2 py-1 transition-colors ${
                    hoveredId === s.id
                      ? "bg-[#e8eef6] text-[#141a24] font-medium"
                      : "text-[#4a5568] hover:bg-white"
                  }`}
                >
                  {s.text}
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-[#dfe5ee] text-[11px]">
              <span className="font-medium text-emerald-800 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Receipts for hovered line:
              </span>
              <div className="mt-1 flex flex-wrap gap-1">
                {activeDemo.receipts.map((r) => (
                  <span
                    key={r.id}
                    className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-[#141a24]"
                  >
                    {r.value} <span className="text-[#718096]">({r.source})</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Honest principles bar */}
      <section className="rounded-xl border border-[#dfe5ee] bg-white p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#1e3a5f] shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-[#141a24]">
              Permitted public sources & assignment safety enforced
            </p>
            <p className="text-[#4a5568] text-xs mt-0.5">
              Built from YC OSS public directory, GitHub public API, company websites obeying{" "}
              <code>robots.txt</code>, and hand-verified curation (rubric ≥ 18/30).{" "}
              <code>ASSIGNMENT_MODE=true</code> blocks any recipient other than your own email.
            </p>
          </div>
        </div>
        <Link
          href="/onboard"
          className="shrink-0 text-xs font-semibold text-[#1e3a5f] hover:underline"
        >
          Begin onboarding →
        </Link>
      </section>
    </div>
  );
}
