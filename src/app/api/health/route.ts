/**
 * Liveness: the process is up and answering. It never touches the database:
 * if Postgres is down, restarting the app would not fix it, so that belongs
 * to the readiness check (/api/ready).
 */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok" }, { headers: { "cache-control": "no-store" } });
}
