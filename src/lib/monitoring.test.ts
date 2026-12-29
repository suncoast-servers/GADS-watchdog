import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { excludedWorkspaceIds, parsePatterns, withoutWorkspaces } from "./exclude.ts";
import { HUB_GRACE_MS, trackHubOutage } from "./hub-outage.ts";
import { applyStreamReport, mergeStreamReports, videoLine } from "./streams.ts";
import type { ClassifiedDevice } from "./types.ts";

const now = 1_800_000_000_000;
const phone = (udid: string) => ({ udid, cause: "online" }) as ClassifiedDevice;

describe("workspace exclusion", () => {
  it("ignores case and punctuation and keeps the other business", () => {
    const ids = excludedWorkspaceIds(
      [
        { id: "1", name: "Acme Deploy" },
        { id: "2", name: "Ac-me Broadcast" },
        { id: "3", name: "Main" },
      ],
      parsePatterns("acme"),
    );
    assert.deepEqual([...ids], ["1", "2"]);
    const kept = withoutWorkspaces([{ workspaceId: "1" }, { workspaceId: "3" }], ids);
    assert.deepEqual(kept, [{ workspaceId: "3" }]);
  });
});

describe("video feed reports", () => {
  it("marks a live phone with a dead feed, until the report goes stale", () => {
    const reports = mergeStreamReports({}, "host", [{ udid: "AB-1", ok: false }], now);
    assert.equal(applyStreamReport(phone("ab1"), reports, now).cause, "stream_dead");
    assert.equal(applyStreamReport(phone("ab1"), reports, now + 10 * 60_000).cause, "online");
  });

  it("does not call unchecked feeds healthy", () => {
    assert.match(videoLine([phone("a")], {}, now), /not checked/);
  });
});

describe("hub outage", () => {
  const settings = { recoverNotify: true };

  it("pages once after the grace, then once on recovery", () => {
    const first = trackHubOutage(null, false, "down", settings, now);
    assert.equal(first.event, null);
    const paged = trackHubOutage(first.outage, false, "down", settings, now + HUB_GRACE_MS);
    assert.equal(paged.event?.severity, "critical");
    const quiet = trackHubOutage(paged.outage, false, "down", settings, now + 2 * HUB_GRACE_MS);
    assert.equal(quiet.event, null);
    const back = trackHubOutage(quiet.outage, true, null, settings, now + 3 * HUB_GRACE_MS);
    assert.equal(back.event?.severity, "recovered");
    assert.equal(back.outage, null);
  });
});
