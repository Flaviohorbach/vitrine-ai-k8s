import { describe, expect, it } from "vitest";
import { createTestDb, databaseDriver, type Db } from "../src/lib/db";
import { checkReadiness } from "../src/lib/health";
import { deploymentHostnames } from "../src/lib/mcp";

describe("database driver", () => {
  it("uses Neon's HTTP driver only for Neon hosts", () => {
    expect(databaseDriver("postgres://u:p@ep-cool-1.sa-east-1.aws.neon.tech/db", "")).toBe("neon");
    expect(databaseDriver("postgres://vitrine:x@postgres:5432/vitrine", "")).toBe("pg");
    expect(databaseDriver("postgres://u:p@db.example.com/db", "")).toBe("pg");
  });

  it("lets DATABASE_DRIVER override the guess", () => {
    expect(databaseDriver("postgres://u:p@proxy.local/db", "neon")).toBe("neon");
    expect(databaseDriver("postgres://u:p@ep-1.neon.tech/db", "pg")).toBe("pg");
  });
});

describe("readiness", () => {
  it("is ready when the database answers", async () => {
    const db = await createTestDb();
    expect(await checkReadiness(async () => db)).toEqual({ ready: true });
  });

  it("is not ready when the database fails", async () => {
    const result = await checkReadiness(async () => {
      throw new Error("connection refused");
    });
    expect(result).toEqual({ ready: false, reason: "connection refused" });
  });

  it("is not ready when the database hangs, within the deadline", async () => {
    const hung: Db = { query: () => new Promise(() => {}) };
    const started = Date.now();
    const result = await checkReadiness(async () => hung, 50);
    expect(result.ready).toBe(false);
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe("MCP hostnames", () => {
  it("accepts the cluster's public hostnames from PUBLIC_HOSTNAMES", () => {
    const hosts = deploymentHostnames({ PUBLIC_HOSTNAMES: "vitrine.localhost, vitrine.onrender.com" } as unknown as NodeJS.ProcessEnv);
    expect(hosts).toEqual(expect.arrayContaining(["vitrine.localhost", "vitrine.onrender.com", "localhost"]));
  });
});
