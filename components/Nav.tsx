"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { ShieldCheck, Lock } from "lucide-react";
import { useWarmpathStore } from "@/lib/store/useWarmpathStore";
import { isAssignmentModeEnabled } from "@/lib/safety";

const NAV_ITEMS = [
  { href: "/onboard", label: "1. Background" },
  { href: "/matches", label: "2. People" },
  { href: "/draft", label: "3. Review & Send" },
  { href: "/track", label: "4. Tracker" },
];

export function Nav() {
  const pathname = usePathname();
  const hydrate = useWarmpathStore((s) => s.hydrate);
  const bundle = useWarmpathStore((s) => s.bundle);
  const userClaims = useWarmpathStore((s) => s.userClaims);
  const outreach = useWarmpathStore((s) => s.outreach);
  const assignmentMode = isAssignmentModeEnabled();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const outreachCount = Object.keys(outreach).length;

  return (
    <header className="sticky top-0 z-30 border-b border-[#dfe5ee] bg-white/95 backdrop-blur">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#1e3a5f] text-white text-sm font-semibold">
              W
            </span>
            <span className="font-editorial text-xl font-semibold text-[#141a24] group-hover:text-[#1e3a5f] transition-colors">
              Warmpath
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#e8eef6] text-[#1e3a5f]"
                      : "text-[#4a5568] hover:text-[#141a24] hover:bg-[#eef2f6]"
                  }`}
                >
                  {item.label}
                  {item.href === "/track" && outreachCount > 0 && (
                    <span className="ml-1.5 inline-flex items-center justify-center px-1.5 py-0.5 text-[11px] rounded-full bg-[#1e3a5f] text-white">
                      {outreachCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          {bundle && (
            <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#eef2f6] text-[#4a5568]">
              {bundle.meta.counts.startups} startups · {bundle.meta.counts.people} people
            </span>
          )}
          <span
            title="Your CV and claims never leave your browser"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#eef2f6] text-[#4a5568]"
          >
            <Lock className="w-3.5 h-3.5 text-[#1e3a5f]" />
            Browser-only ({userClaims.length} claims)
          </span>
          {assignmentMode && (
            <span
              title="ASSIGNMENT_MODE=true: non-self recipients are blocked"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Test-send only
            </span>
          )}
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav aria-label="Mobile" className="md:hidden flex items-center gap-1 overflow-x-auto px-4 pb-2.5">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap px-3 py-1 rounded-md text-xs font-medium ${
                active ? "bg-[#e8eef6] text-[#1e3a5f]" : "text-[#4a5568] bg-[#eef2f6]"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
