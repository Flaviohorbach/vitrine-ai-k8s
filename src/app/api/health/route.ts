/**
 * Liveness: the process is up and answering. It never touches the database:
 * if Postgres is down, restarting the app would not fix it, so that belongs
 * to the readiness check (/api/ready). The version (the commit the image was
 * built from) lets a deploy check that the new build is the one answering.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok", version: process.env.APP_VERSION ?? "dev" }, { headers: { "cache-control": "no-store" } });
}
