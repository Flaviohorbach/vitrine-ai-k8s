import { getDb } from "@/lib/db";
import { checkReadiness } from "@/lib/health";

export const dynamic = "force-dynamic";

/** Readiness: 200 only when the database answers. The reason is logged, not returned. */
export async function GET() {
  const { ready, reason } = await checkReadiness(getDb);
  if (!ready) console.warn(`Not ready: ${reason}`);
  return Response.json({ status: ready ? "ready" : "not ready" }, { status: ready ? 200 : 503, headers: { "cache-control": "no-store" } });
}
