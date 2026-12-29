import { excludedWorkspaceIds, parsePatterns, withoutWorkspaces } from "./exclude";
import { GadsClient } from "./gads";
import type { GadsDevice, Settings } from "./types";

import { mergeHubs } from "./merge-hubs";

export { mergeHubs };

export type HubConfig = { url: string; username: string; password: string; origin: string };

export type HubRead = {
  url: string;
  name: string;
  ok: boolean;
  error: string | null;
  devices: GadsDevice[];
  excluded: string[];
};

type Excluded = { at: number; workspaceIds: Set<string>; udids: string[] };

const clients = new Map<string, GadsClient>();
const lastExcluded = new Map<string, Excluded>();

export function hubConfigs(settings: Settings): HubConfig[] {
  const first: HubConfig = {
    url: settings.gadsUrl,
    username: settings.gadsUsername,
    password: settings.gadsPassword,
    origin: settings.gadsOrigin,
  };
  if (!settings.gads2Url) return [first];
  return [
    first,
    {
      url: settings.gads2Url,
      username: settings.gads2Username || settings.gadsUsername,
      password: settings.gads2Password || settings.gadsPassword,
      origin: "",
    },
  ];
}

/** Kept between polls so each poll does not log in again. */
export function clientFor(settings: Settings, hub: HubConfig): GadsClient {
  const id = [hub.url, hub.username, hub.password, hub.origin, settings.gadsAuthEnabled].join("\n");
  let client = clients.get(id);
  if (!client) {
    client = new GadsClient(hub.url, hub.username, hub.password, settings.gadsAuthEnabled, hub.origin);
    clients.set(id, client);
  }
  return client;
}

export async function readHubs(settings: Settings, now: number): Promise<HubRead[]> {
  const reads = await Promise.all(hubConfigs(settings).map((hub) => readHub(settings, hub, now)));
  // Judge runtime only on phones that survive the merge: a stale copy on one hub is not a fault.
  const shown = new Set(mergeHubs(reads));
  for (const read of reads) {
    if (!read.error && read.devices.some((d) => shown.has(d) && d.runtimeKnown === false)) {
      read.error = "At least one provider did not return runtime. Those phones were not marked down";
    }
  }
  return reads;
}

async function readHub(settings: Settings, hub: HubConfig, now: number): Promise<HubRead> {
  const name = `GADS hub ${hub.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  const failed = (error: string): HubRead => ({
    url: hub.url,
    name,
    ok: false,
    error,
    devices: [],
    // Still keep its excluded phones out while it is away.
    excluded: lastExcluded.get(hub.url)?.udids ?? [],
  });
  try {
    const client = clientFor(settings, hub);
    if (!(await client.health())) return failed("Could not log in or reach the hub");
    const workspaceId = await client.resolveWorkspaceId(settings.workspaceId);
    let devices = await client.listDevices(workspaceId);
    let excluded: string[] = [];
    const patterns = parsePatterns(settings.excludeWorkspaces);
    if (patterns.length) {
      let cached = lastExcluded.get(hub.url);
      let workspaceIds = cached?.workspaceIds;
      if (!cached || now - cached.at > 60_000) {
        const workspaces = await client.listWorkspaces();
        if (workspaces.length) workspaceIds = excludedWorkspaceIds(workspaces, patterns);
      }
      // Never report phones that might belong to an excluded workspace.
      if (!workspaceIds) return failed("Could not read workspaces, so excluded phones cannot be told apart");
      const kept = withoutWorkspaces(devices, workspaceIds);
      excluded = devices.filter((device) => !kept.includes(device)).map((device) => device.udid);
      const at = cached && now - cached.at <= 60_000 ? cached.at : now;
      cached = { at, workspaceIds, udids: excluded };
      lastExcluded.set(hub.url, cached);
      devices = kept;
    }
    let error: string | null = null;
    if (!devices.length && !excluded.length) error = "Hub is up, but returned no devices";
    return { url: hub.url, name, ok: true, error, devices, excluded };
  } catch (err) {
    return failed(err instanceof Error ? err.message : "Failed to reach GADS");
  }
}
