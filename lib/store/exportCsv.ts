import type { Outreach, Person, Startup } from "@/lib/types";

function csvEscape(val: string): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export function buildTrackerCsv(
  outreachList: Outreach[],
  peopleById: Map<string, Person>,
  startupsById: Map<string, Startup>
): string {
  const headers = [
    "Person",
    "Role",
    "Startup",
    "City",
    "Status",
    "Sent At",
    "Follow-up At",
    "Chat At",
    "Notes",
    "Updated At",
  ];
  const rows = [headers.join(",")];

  for (const item of outreachList) {
    const p = peopleById.get(item.person_id);
    const st = p ? startupsById.get(p.startup_id) : undefined;
    rows.push(
      [
        csvEscape(p?.name || item.person_id),
        csvEscape(p?.role || ""),
        csvEscape(st?.name || ""),
        csvEscape(st?.city || ""),
        csvEscape(item.status),
        csvEscape(item.sent_at || ""),
        csvEscape(item.followup_at || ""),
        csvEscape(item.chat_at || ""),
        csvEscape(item.notes || ""),
        csvEscape(item.updated_at || ""),
      ].join(",")
    );
  }
  return rows.join("\r\n");
}
