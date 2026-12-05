"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, Filter, Search, Users } from "lucide-react";
import { scoreAndRankMatches } from "@/lib/match/scorer";
import { useWarmpathStore } from "@/lib/store/useWarmpathStore";
import type { EmailStatus, UserIntent } from "@/lib/types";

const STATUS_DOT: Record<EmailStatus, { color: string; label: string }> = {
  verified: { color: "bg-emerald-500", label: "Verified" },
  risky: { color: "bg-amber-500", label: "Catch-all / Risky" },
  unknown: { color: "bg-slate-400", label: "Unconfirmed" },
  invalid: { color: "bg-red-500", label: "Invalid" },
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || "")
    .join("");
}

export default function MatchesPage() {
  const bundle = useWarmpathStore((s) => s.bundle);
  const bundleLoading = useWarmpathStore((s) => s.bundleLoading);
  const bundleError = useWarmpathStore((s) => s.bundleError);
  const profile = useWarmpathStore((s) => s.profile);
  const userClaims = useWarmpathStore((s) => s.userClaims);
  const outreach = useWarmpathStore((s) => s.outreach);
  const setIntent = useWarmpathStore((s) => s.setIntent);
  const filterCities = useWarmpathStore((s) => s.filterCities);
  const filterDomains = useWarmpathStore((s) => s.filterDomains);
  const filterStages = useWarmpathStore((s) => s.filterStages);
  const searchQuery = useWarmpathStore((s) => s.searchQuery);
  const setFilters = useWarmpathStore((s) => s.setFilters);

  const [expandedPersonId, setExpandedPersonId] = useState<string | null>(null);

  const allCities = useMemo(() => {
    if (!bundle) return [];
    return Array.from(new Set(bundle.startups.map((s) => s.city))).sort();
  }, [bundle]);

  const allDomains = useMemo(() => {
    if (!bundle) return [];
    const counts = new Map<string, number>();
    for (const s of bundle.startups) {
      for (const d of s.domain_tags) counts.set(d, (counts.get(d) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([d]) => d);
  }, [bundle]);

  const allStages = useMemo(() => {
    if (!bundle) return [];
    return Array.from(new Set(bundle.startups.map((s) => s.stage))).sort();
  }, [bundle]);

  const ranked = useMemo(() => {
    if (!bundle) return [];
    const queuedPersonIds = new Set(Object.keys(outreach));
    const queuedStartupIds = new Set(
      Object.values(outreach)
        .map((o) => bundle.people.find((p) => p.id === o.person_id)?.startup_id)
        .filter(Boolean) as string[]
    );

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
      {
        intent: profile.intent,
        cities: filterCities,
        domains: filterDomains,
        stages: filterStages,
        searchQuery,
        queuedPersonIds,
        queuedStartupIds,
      }
    );
  }, [bundle, userClaims, outreach, profile.intent, filterCities, filterDomains, filterStages, searchQuery]);

  if (bundleLoading) {
    return (
      <div className="rounded-xl border border-[#dfe5ee] bg-white p-10 text-center text-sm text-[#4a5568]">
        Loading verified Indian startup dataset & embeddings...
      </div>
    );
  }

  if (bundleError || !bundle) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        {bundleError || "Could not load dataset bundle."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Counter + Onboarding nudge */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#1e3a5f]">
            <Users className="w-3.5 h-3.5" />
            {ranked.length} people ranked for you
          </div>
          <h1 className="font-editorial text-3xl text-[#141a24] mt-1">
            2. Find the right founders
          </h1>
          <p className="text-sm text-[#4a5568] mt-1">
            Ranked by Warm-path score (0–100) from your {userClaims.length} claims. Every reason
            links back to real startup & founder receipts.
          </p>
        </div>

        {userClaims.length === 0 && (
          <Link
            href="/onboard"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1e3a5f] text-white text-xs font-medium hover:bg-[#162d4a]"
          >
            Add your CV for personalized ranking
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {/* Visible filter bar (Section 22.2) */}
      <div className="rounded-xl border border-[#dfe5ee] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#718096] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setFilters({ searchQuery: e.target.value })}
              placeholder="Search founder, startup, tech stack, or city..."
              className="w-full rounded-lg border border-[#dfe5ee] pl-9 pr-3 py-2 text-sm bg-[#fcfcfd] focus:outline-none focus:border-[#1e3a5f]"
            />
          </div>

          <div className="flex items-center gap-2 text-xs">
            <Filter className="w-3.5 h-3.5 text-[#718096]" />
            <select
              value={profile.intent}
              onChange={(e) => setIntent(e.target.value as UserIntent)}
              className="rounded-lg border border-[#dfe5ee] px-2.5 py-2 text-xs bg-[#fcfcfd] font-medium"
            >
              <option value="internship">Intent: Internship</option>
              <option value="full-time">Intent: Full-time</option>
              <option value="advice">Intent: Advice</option>
              <option value="collab">Intent: Collab</option>
            </select>

            <select
              value={filterCities[0] || ""}
              onChange={(e) =>
                setFilters({ filterCities: e.target.value ? [e.target.value] : [] })
              }
              className="rounded-lg border border-[#dfe5ee] px-2.5 py-2 text-xs bg-[#fcfcfd]"
            >
              <option value="">All cities</option>
              {allCities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={filterStages[0] || ""}
              onChange={(e) =>
                setFilters({ filterStages: e.target.value ? [e.target.value] : [] })
              }
              className="rounded-lg border border-[#dfe5ee] px-2.5 py-2 text-xs bg-[#fcfcfd]"
            >
              <option value="">All stages</option>
              {allStages.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Domain tag chips */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[#718096] mr-1">Domains:</span>
          {allDomains.map((dom) => {
            const active = filterDomains.includes(dom);
            return (
              <button
                key={dom}
                type="button"
                onClick={() =>
                  setFilters({
                    filterDomains: active
                      ? filterDomains.filter((d) => d !== dom)
                      : [...filterDomains, dom],
                  })
                }
                className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                  active
                    ? "bg-[#1e3a5f] text-white"
                    : "bg-[#eef2f6] text-[#4a5568] hover:bg-[#dfe5ee]"
                }`}
              >
                {dom}
              </button>
            );
          })}
          {(filterCities.length > 0 || filterDomains.length > 0 || filterStages.length > 0 || searchQuery) && (
            <button
              type="button"
              onClick={() =>
                setFilters({
                  filterCities: [],
                  filterDomains: [],
                  filterStages: [],
                  searchQuery: "",
                })
              }
              className="ml-auto text-xs text-[#1e3a5f] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Empty filter state */}
      {ranked.length === 0 ? (
        <div className="rounded-xl border border-[#dfe5ee] bg-white p-10 text-center space-y-2">
          <p className="text-sm font-medium text-[#141a24]">
            No founders match the current filters.
          </p>
          <button
            type="button"
            onClick={() =>
              setFilters({
                filterCities: [],
                filterDomains: [],
                filterStages: [],
                searchQuery: "",
              })
            }
            className="text-xs font-semibold text-[#1e3a5f] hover:underline cursor-pointer"
          >
            Clear filters
          </button>
        </div>
      ) : (
        /* Table / Card list matching Section 22.2: Rank, Person, Role, Startup, City, Connection + "+N", Email confidence */
        <div className="rounded-xl border border-[#dfe5ee] bg-white overflow-hidden">
          <div className="hidden md:grid grid-cols-12 gap-3 px-5 py-3 bg-[#f8fafc] border-b border-[#dfe5ee] text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
            <div className="col-span-1">Score</div>
            <div className="col-span-3">Person</div>
            <div className="col-span-3">Startup & City</div>
            <div className="col-span-3">Why relevant</div>
            <div className="col-span-2 text-right">Email & Action</div>
          </div>

          <div className="divide-y divide-[#dfe5ee]">
            {ranked.map((m, idx) => {
              const status = m.email?.status || "unknown";
              const dot = STATUS_DOT[status];
              const isExpanded = expandedPersonId === m.person.id;
              const overflowCount = Math.max(0, m.all_shared_claims.length - 1);

              return (
                <div key={m.person.id} className="px-5 py-4 hover:bg-[#fafbfd] transition-colors">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                    {/* Rank + Score ring */}
                    <div className="md:col-span-1 flex items-center gap-2">
                      <span className="text-xs text-[#718096] w-5">#{idx + 1}</span>
                      <span
                        title={`Warm-path score: ${m.score}/100`}
                        className="inline-flex items-center justify-center h-9 w-9 rounded-full border-2 border-[#1e3a5f] bg-[#e8eef6] text-[#1e3a5f] text-xs font-bold"
                      >
                        {m.score}
                      </span>
                    </div>

                    {/* Person */}
                    <div className="md:col-span-3 flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-[#1e3a5f]/10 text-[#1e3a5f] flex items-center justify-center text-xs font-semibold shrink-0">
                        {initials(m.person.name)}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/person/${m.person.id}`}
                          className="text-sm font-semibold text-[#141a24] hover:text-[#1e3a5f] hover:underline truncate block"
                        >
                          {m.person.name}
                        </Link>
                        <div className="text-xs text-[#4a5568] truncate">{m.person.role}</div>
                      </div>
                    </div>

                    {/* Startup & City */}
                    <div className="md:col-span-3 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#141a24] truncate">
                          {m.startup.name}
                        </span>
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#eef2f6] text-[#4a5568]">
                          {m.startup.stage}
                        </span>
                      </div>
                      <div className="text-xs text-[#4a5568] truncate">
                        {m.startup.city} · {m.startup.domain_tags.slice(0, 2).join(", ")}
                      </div>
                    </div>

                    {/* Top reasons + "+N" overflow */}
                    <div className="md:col-span-3 space-y-1">
                      <div className="flex flex-wrap items-center gap-1">
                        {m.top_reasons.slice(0, 2).map((r, rIdx) => (
                          <span
                            key={rIdx}
                            className="inline-block px-2 py-0.5 rounded bg-[#e8eef6] text-[#1e3a5f] text-[11px] font-medium"
                          >
                            {r.label}
                          </span>
                        ))}
                        {overflowCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPersonId(isExpanded ? null : m.person.id)
                            }
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#dfe5ee] bg-white text-[11px] text-[#4a5568] hover:border-[#1e3a5f] cursor-pointer"
                          >
                            +{overflowCount}
                            {isExpanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                      {m.alternative_person && (
                        <div className="text-[11px] text-[#718096]">
                          Also consider:{" "}
                          <Link
                            href={`/person/${m.alternative_person.id}`}
                            className="underline hover:text-[#1e3a5f]"
                          >
                            {m.alternative_person.name}
                          </Link>
                        </div>
                      )}
                    </div>

                    {/* Email confidence dot + Draft CTA */}
                    <div className="md:col-span-2 flex items-center md:justify-end gap-3">
                      <span
                        title={`${dot.label} (${m.email?.method || "none"})`}
                        className="inline-flex items-center gap-1.5 text-xs text-[#4a5568]"
                      >
                        <span className={`h-2.5 w-2.5 rounded-full ${dot.color}`} />
                        <span className="hidden sm:inline">{dot.label}</span>
                      </span>
                      <Link
                        href={`/draft?person=${encodeURIComponent(m.person.id)}`}
                        className="px-3 py-1.5 rounded-lg bg-[#1e3a5f] text-white text-xs font-medium hover:bg-[#162d4a] transition-colors"
                      >
                        Draft
                      </Link>
                    </div>
                  </div>

                  {/* Expanded "+N" shared ground panel */}
                  {isExpanded && m.all_shared_claims.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-[#eef2f6] flex flex-wrap gap-1.5 items-center text-xs">
                      <span className="text-[#718096] font-medium mr-1">
                        All shared-ground claims:
                      </span>
                      {m.all_shared_claims.map((c) => (
                        <span
                          key={c.id}
                          className="px-2 py-0.5 rounded bg-[#f5f7fa] border border-[#dfe5ee] text-[#141a24]"
                        >
                          <strong className="text-[#1e3a5f] uppercase text-[10px] mr-1">
                            {c.kind}
                          </strong>
                          {c.value}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
