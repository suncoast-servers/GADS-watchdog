import {
  loadSettings,
  loadStreamReports,
  saveStreamReports,
  tokenFromAuthHeader,
} from "@/lib/store";
import { mergeStreamReports } from "@/lib/streams";

export const dynamic = "force-dynamic";

/** A provider host posts whether each phone's video feed is producing frames. */
export async function POST(request: Request) {
  const token = tokenFromAuthHeader(request.headers.get("authorization"));
  if (!token || token !== loadSettings().collectorToken) {
    return Response.json({ error: "Invalid collector token" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    hostname?: unknown;
    streams?: unknown;
  } | null;
  if (!body || !Array.isArray(body.streams)) {
    return Response.json({ error: "Expected { hostname, streams: [{ udid, ok }] }" }, { status: 400 });
  }
  const host = typeof body.hostname === "string" ? body.hostname : "unknown-host";
  saveStreamReports(mergeStreamReports(loadStreamReports(), host, body.streams, Date.now()));
  return Response.json({ ok: true });
}
