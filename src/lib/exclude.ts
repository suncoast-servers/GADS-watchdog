/** One hub can serve more than one business. These helpers drop the other one's phones. */

const squash = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

export function parsePatterns(raw: string): string[] {
  return raw.split(",").map(squash).filter(Boolean);
}

export function excludedWorkspaceIds(
  workspaces: { id?: string; _id?: string; name?: string }[],
  patterns: string[],
): Set<string> {
  const ids = new Set<string>();
  for (const workspace of workspaces) {
    const id = (workspace.id ?? workspace._id ?? "").trim();
    const name = squash(workspace.name ?? "");
    if (id && patterns.some((pattern) => name.includes(pattern))) ids.add(id);
  }
  return ids;
}

export function withoutWorkspaces<T extends { workspaceId: string }>(
  devices: T[],
  excluded: Set<string>,
): T[] {
  return devices.filter((device) => !excluded.has(device.workspaceId));
}
