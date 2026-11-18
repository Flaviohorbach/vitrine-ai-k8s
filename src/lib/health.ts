import type { Db } from "./db";

/**
 * Readiness: can this instance serve a store right now? Kubernetes stops
 * sending traffic to a pod that answers "no" and starts again when it
 * recovers, without restarting it. The check has a deadline, so a hung
 * database makes the pod unready instead of holding the probe open.
 */
export async function checkReadiness(getDb: () => Promise<Db>, timeoutMs = 2_000): Promise<{ ready: boolean; reason?: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`database did not answer in ${timeoutMs} ms`)), timeoutMs);
  });
  try {
    await Promise.race([(async () => (await getDb()).query("SELECT 1"))(), deadline]);
    return { ready: true };
  } catch (error) {
    return { ready: false, reason: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
  }
}
