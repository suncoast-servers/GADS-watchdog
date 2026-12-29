import type { ClassifiedDevice, StreamReport } from "./types.ts";

/** A checker that stopped reporting must not keep a phone marked as having no video. */
export const STREAM_REPORT_STALE_MS = 5 * 60_000;

export const streamKey = (udid: string) => udid.trim().toLowerCase().replace(/-/g, "");

function fresh(
  reports: Record<string, StreamReport>,
  udid: string,
  now: number,
): StreamReport | null {
  const report = reports[streamKey(udid)];
  return report && now - report.at < STREAM_REPORT_STALE_MS ? report : null;
}

export function applyStreamReport(
  device: ClassifiedDevice,
  reports: Record<string, StreamReport>,
  now: number,
): ClassifiedDevice {
  const report = fresh(reports, device.udid, now);
  if (device.cause !== "online" || !report || report.ok) return device;
  return {
    ...device,
    cause: "stream_dead",
    causeLabel: "No video",
    causeDetail:
      "GADS reports the phone live, but its provider host reads no frames from the video feed, so viewers see nothing. Check that the screen broadcast is running on the phone.",
  };
}

/** Says how much of the video was really checked, so silence is never read as healthy. */
export function videoLine(
  devices: ClassifiedDevice[],
  reports: Record<string, StreamReport>,
  now: number,
): string {
  const reachable = devices.filter(
    (device) => device.cause === "online" || device.cause === "stream_dead",
  );
  const checked = reachable.filter((device) => fresh(reports, device.udid, now));
  if (!checked.length) return "Video feeds: not checked (no stream checker is reporting).";
  const good = checked.filter((device) => device.cause === "online").length;
  const unchecked = reachable.length - checked.length;
  return `Video feeds: ${good} of ${checked.length} checked are sending frames${unchecked ? `, ${unchecked} not checked` : ""}.`;
}

export function mergeStreamReports(
  previous: Record<string, StreamReport>,
  host: string,
  rows: unknown,
  now: number,
): Record<string, StreamReport> {
  const next: Record<string, StreamReport> = {};
  for (const [udid, report] of Object.entries(previous)) {
    if (now - report.at < STREAM_REPORT_STALE_MS) next[udid] = report;
  }
  for (const row of Array.isArray(rows) ? rows : []) {
    const { udid, ok } = (row ?? {}) as { udid?: unknown; ok?: unknown };
    if (typeof udid !== "string" || typeof ok !== "boolean" || !udid.trim()) continue;
    next[streamKey(udid)] = { ok, at: now, host };
  }
  return next;
}
