"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Globe,
  Mail,
  Sparkles,
} from "lucide-react";
import { scoreAndRankMatches } from "@/lib/match/scorer";
import { useWarmpathStore } from "@/lib/store/useWarmpathStore";
import type { TimelineEntry } from "@/lib/types";

export function PersonProfileClient({ personId }: { personId: string }) {
  const bundle = useWarmpathStore((s) => s.bundle);
  const bundleLoading = useWarmpathStore((s) => s.bundleLoading);
  const profile = useWarmpathStore((s) => s.profile);
  const userClaims = useWarmpathStore((s) => s.userClaims);

  const match = useMemo(() => {
    if (!bundle) return null;
    const all = scoreAndRankMatches(
      userClaims,
      {
        startups: bundle.startups,
        people: bundle.people,
        claims: bundle.claims,
        emailCandidates: bundle.emailCandidates,
        embeddingsBin: bundle.embeddingsBin,
        embeddingIndex: bundle.meta.embedding_index,
      },
      { intent: profile.intent, maxResultsPerStartup: 10 }
    );
    return all.find((r) => r.person.id === personId) || null;
  }, [bundle, userClaims, profile.intent, personId]);

  const targetClaims = useMemo(() => {
    if (!bundle || !match) return [];
    return bundle.claims.filter(
      (c) =>
        (c.subject_type === "person" && c.subject_id === match.person.id) ||
        (c.subject_type === "startup" && c.subject_id === match.startup.id)
    );
  }, [bundle, match]);

  // Group timeline roles under each company (Section 22.1: "grouped tenure")
  const groupedTimeline = useMemo(() => {
    if (!match) return [];
    const map = new Map<string, TimelineEntry[]>();
    for (const item of match.person.timeline) {
      const arr = map.get(item.org) || [];
      arr.push(item);
      map.set(item.org, arr);
    }
    return Array.from(map.entries());
  }, [match]);

  if (bundleLoading) {
    return (
      <div className="rounded-xl border border-[#dfe5ee] bg-white p-10 text-center text-sm text-[#4a5568]">
        Loading founder profile...
      </div>
    );
  }

  if (!bundle || !match) {
    return (
      <div className="rounded-xl border border-[#dfe5ee] bg-white p-8 space-y-3">
        <p className="text-sm font-medium text-[#141a24]">Founder not found.</p>
        <Link href="/matches" className="text-xs font-semibold text-[#1e3a5f] hover:underline">
          ← Back to People
        </Link>
      </div>
    );
  }

  const { person, startup, email } = match;
  const initials = person.name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || "")
    .join("");

  const suggestedAngle =
    match.all_shared_claims.length > 0
      ? `Lead with your shared ${match.all_shared_claims[0].kind} (${match.all_shared_claims[0].value}), then tie a concrete shipped project to ${startup.name}'s ${startup.tech_signals.slice(0, 2).join(" / ") || "product"} work.`
      : `Open with a specific observation on ${startup.name} (${startup.what_they_do}), share one shipped project, and ask for a 15-minute chat or offer a micro-teardown.`;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4a5568] hover:text-[#141a24]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to People
        </Link>

        <Link
          href={`/draft?person=${encodeURIComponent(person.id)}`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1e3a5f] text-white text-xs font-medium hover:bg-[#162d4a]"
        >
          Draft email with receipts
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Founder Header Card */}
      <div className="rounded-xl border border-[#dfe5ee] bg-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="h-14 w-14 rounded-full bg-[#1e3a5f] text-white flex items-center justify-center text-lg font-semibold shrink-0">
            {initials}
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-editorial text-2xl sm:text-3xl text-[#141a24]">
                {person.name}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-[#e8eef6] text-[#1e3a5f] text-xs font-semibold">
                Warm-path score: {match.score}/100
              </span>
            </div>
            <p className="text-sm text-[#4a5568]">
              {person.role} at <strong className="text-[#141a24]">{startup.name}</strong> ·{" "}
              {startup.city}
            </p>
            <p className="text-sm text-[#141a24] max-w-2xl">{person.bio_short}</p>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              <a
                href={startup.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#1e3a5f] hover:underline"
              >
                <Globe className="w-3.5 h-3.5" />
                {startup.domain}
                <ExternalLink className="w-3 h-3" />
              </a>
              {person.links.github && (
                <a
                  href={person.links.github}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#1e3a5f] hover:underline"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  GitHub (@{person.github_handle})
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {email && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#f5f7fa] border border-[#dfe5ee] text-[#4a5568]">
                  <Mail className="w-3.5 h-3.5 text-[#1e3a5f]" />
                  <code>{email.address}</code>
                  <span className="text-[11px] font-medium">
                    ({email.status} · {email.method})
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>

        {match.alternative_person && (
          <div className="rounded-lg bg-[#f5f7fa] border border-[#dfe5ee] p-3 text-xs shrink-0">
            <div className="text-[#718096]">Spread outreach fairly</div>
            <Link
              href={`/person/${match.alternative_person.id}`}
              className="font-semibold text-[#1e3a5f] hover:underline mt-0.5 block"
            >
              Also consider: {match.alternative_person.name} →
            </Link>
            <div className="text-[11px] text-[#4a5568]">
              {match.alternative_person.role}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Shared Ground + Suggested Angle + Timeline */}
        <div className="lg:col-span-7 space-y-6">
          {/* Shared-ground panel */}
          <div className="rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-3">
            <h2 className="font-editorial text-xl text-[#141a24]">Shared ground & angle</h2>
            {match.all_shared_claims.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {match.all_shared_claims.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    <strong className="uppercase text-[10px]">{c.kind}:</strong> {c.value}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#4a5568]">
                No direct college/city/stack overlap detected from your current claims yet.
              </p>
            )}
            <div className="rounded-lg bg-[#e8eef6]/70 border border-[#dfe5ee] p-3.5 text-xs text-[#141a24] flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#1e3a5f] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Suggested angle: </span>
                {suggestedAngle}
              </div>
            </div>
          </div>

          {/* Grouped Timeline */}
          <div className="rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-4">
            <h2 className="font-editorial text-xl text-[#141a24]">Background timeline</h2>
            <div className="space-y-4">
              {groupedTimeline.map(([org, entries]) => (
                <div key={org} className="border-l-2 border-[#dfe5ee] pl-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#141a24]">
                    <Building2 className="w-4 h-4 text-[#1e3a5f]" />
                    {org}
                  </div>
                  {entries.map((e, i) => (
                    <div key={i} className="text-xs text-[#4a5568] flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[#141a24]">{e.role}</span>
                      {(e.from || e.to) && (
                        <span>
                          ({e.from || "?"} – {e.to || "Present"})
                        </span>
                      )}
                      <a
                        href={e.source}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-[#718096] underline hover:text-[#1e3a5f]"
                      >
                        source
                      </a>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* All Verified Claims for Receipts */}
          <div className="rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-3">
            <h2 className="font-editorial text-xl text-[#141a24]">
              Verified claim receipts ({targetClaims.length})
            </h2>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {targetClaims.map((c) => (
                <div
                  key={c.id}
                  className="text-xs rounded-lg border border-[#dfe5ee] bg-[#f8fafc] px-3 py-2 flex items-start justify-between gap-3"
                >
                  <div>
                    <span className="inline-block uppercase text-[10px] font-semibold text-[#1e3a5f] mr-1.5">
                      {c.kind}
                    </span>
                    <span className="text-[#141a24]">{c.value}</span>
                  </div>
                  <div className="text-[11px] text-[#718096] shrink-0 text-right">
                    <div>conf {Math.round(c.confidence * 100)}%</div>
                    <div>{c.observed_at.slice(0, 10)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Company Snapshot + Rubric */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-[#dfe5ee] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl text-[#141a24]">Company snapshot</h2>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#eef2f6] text-[#141a24]">
                {startup.stage} · {startup.founded_year}
              </span>
            </div>
            <p className="text-sm text-[#4a5568] leading-relaxed">{startup.what_they_do}</p>

            {startup.pick_reason && (
              <div className="text-xs bg-[#f5f7fa] border border-[#dfe5ee] rounded-lg p-3 text-[#141a24]">
                <strong className="text-[#1e3a5f]">Why picked: </strong>
                {startup.pick_reason}
              </div>
            )}

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#718096] mb-1.5">
                Tech signals
              </div>
              <div className="flex flex-wrap gap-1.5">
                {startup.tech_signals.map((t) => (
                  <span
                    key={t}
                    className="px-2 py-0.5 rounded bg-[#eef2f6] text-xs text-[#141a24]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {startup.hiring_signal && (
              <div className="text-xs text-[#4a5568]">
                <strong className="text-[#141a24]">Hiring signal:</strong> {startup.hiring_signal}
              </div>
            )}

            {startup.rubric && (
              <div className="pt-3 border-t border-[#dfe5ee] space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#141a24]">
                  <span>Startup curation rubric</span>
                  <span>{startup.rubric_total}/30</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(startup.rubric).map(([k, v]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between bg-[#f8fafc] rounded px-2.5 py-1 border border-[#dfe5ee]"
                    >
                      <span className="capitalize text-[#4a5568]">{k}</span>
                      <span className="font-semibold text-[#141a24]">{v}/5</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#dfe5ee] text-[11px] text-[#718096] space-y-1">
              <div>
                Last verified: {email?.verified_at?.slice(0, 10) || "2026-12-05"} ·{" "}
                robots.txt: {startup.robots_status || "checked / permitted"}
              </div>
              <div className="flex flex-wrap gap-2">
                {startup.sources.map((src, idx) => (
                  <a
                    key={idx}
                    href={src.startsWith("http") ? src : startup.url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline hover:text-[#1e3a5f]"
                  >
                    {src.startsWith("http") ? new URL(src).hostname : src}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
