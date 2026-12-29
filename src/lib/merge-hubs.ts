import type { GadsDevice } from "./types.ts";

const key = (udid: string) => udid.trim().toLowerCase().replace(/-/g, "");

/**
 * Later hubs win for a phone listed twice. A phone excluded on any hub stays
 * out, so a stale record on the other one cannot bring it back.
 */
export function mergeHubs(reads: { devices: GadsDevice[]; excluded: string[] }[]): GadsDevice[] {
  const excluded = new Set(reads.flatMap((read) => read.excluded.map(key)));
  const byUdid = new Map<string, GadsDevice>();
  for (const read of reads) {
    for (const device of read.devices) {
      if (!excluded.has(key(device.udid))) byUdid.set(key(device.udid), device);
    }
  }
  return [...byUdid.values()];
}
