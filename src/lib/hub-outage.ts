import type { FarmEvent, Settings } from "./types.ts";

export type HubOutage = { since: number; alerted: boolean };

/** A hub restart should not page. Longer than this and someone needs to look. */
export const HUB_GRACE_MS = 3 * 60_000;

export function trackHubOutage(
  previous: HubOutage | null,
  hubOk: boolean,
  hubError: string | null,
  settings: Pick<Settings, "recoverNotify">,
  now: number,
  name = "GADS hub",
): { outage: HubOutage | null; event: FarmEvent | null } {
  const base = { id: `hub-${name}-${now}`, at: now, udid: "HUB", name, notified: false };
  if (hubOk) {
    const event: FarmEvent | null =
      previous?.alerted && settings.recoverNotify
        ? {
            ...base,
            severity: "recovered",
            cause: "online",
            title: `${name} is back`,
            detail: `Reachable again after ${Math.round((now - previous.since) / 60_000)} minutes.`,
          }
        : null;
    return { outage: null, event };
  }
  const outage = previous ?? { since: now, alerted: false };
  if (outage.alerted || now - outage.since < HUB_GRACE_MS) return { outage, event: null };
  return {
    outage: { ...outage, alerted: true },
    event: {
      ...base,
      severity: "critical",
      cause: "hub_unreachable",
      title: `${name} is unreachable`,
      detail: `Phones are not being monitored until it answers.${hubError ? ` ${hubError}` : ""}`,
    },
  };
}
