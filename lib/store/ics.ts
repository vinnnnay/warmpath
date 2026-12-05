/**
 * Generate a standard .ics calendar invite for a booked coffee chat.
 */
export function buildChatIcs(params: {
  personName: string;
  startupName: string;
  startIso: string; // e.g. 2026-12-10T10:30:00
  durationMinutes?: number;
  notes?: string;
}): string {
  const dt = new Date(params.startIso);
  const validDt = Number.isNaN(dt.getTime()) ? new Date(Date.now() + 3 * 86400_000) : dt;
  const endDt = new Date(validDt.getTime() + (params.durationMinutes || 15) * 60_000);

  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

  const uid = `warmpath-chat-${Date.now()}@warmpath.local`;
  const summary = `Coffee chat: ${params.personName} (${params.startupName})`;
  const desc = (params.notes || "Booked via Warmpath receipts-first outreach.").replace(/\r?\n/g, "\\n");

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Warmpath//Outreach Tracker//EN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(validDt)}`,
    `DTEND:${fmt(endDt)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${desc}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
