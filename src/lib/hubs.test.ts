import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeHubs } from "./merge-hubs.ts";
import type { GadsDevice } from "./types.ts";

const phone = (udid: string, name: string) => ({ udid, name }) as GadsDevice;

describe("two hubs", () => {
  it("takes a shared phone from the second hub", () => {
    const merged = mergeHubs([
      { devices: [phone("A-1", "old"), phone("B", "farm")], excluded: [] },
      { devices: [phone("a1", "new")], excluded: [] },
    ]);
    assert.deepEqual(merged.map((item) => item.name), ["new", "farm"]);
  });

  it("keeps an excluded phone out even if the other hub still lists it", () => {
    const merged = mergeHubs([
      { devices: [phone("A-1", "stale copy")], excluded: [] },
      { devices: [], excluded: ["a1"] },
    ]);
    assert.deepEqual(merged, []);
  });
});
