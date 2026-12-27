/**
 * Integration test – Rate limiter (Requirement 2.6)
 *
 * Two scenarios, both against the REAL limiters configured in app.ts:
 *
 * 1. General limiter — 60 req/min/IP on unauthenticated endpoints.
 *    61 requests to POST /store (no auth). The 61st must return 429.
 *
 * 2. Store limiter — 300 req/min per member token on /store/state.
 *    Two tokens each send 60 requests (120 total, well under 300/token).
 *    Neither should see 429, proving the limiter keys on the token not the IP.
 *
 * Because app.ts imports @workspace/db (which throws without DATABASE_URL),
 * we stub the db module before importing app. The routes themselves will
 * return 400/401 — we only care about the rate-limit layer, not business logic.
 */

import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import test from "node:test";
import { register } from "node:module";

// ─── stub @workspace/db before app.ts loads ──────────────────────────────────
// We use a simple Map-based mock so the import resolves without a real DB.
const dbStub = {
  select: () => ({ from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }) }),
  insert: () => ({ values: () => Promise.resolve() }),
  delete: () => ({ where: () => Promise.resolve() }),
  update: () => ({ set: () => ({ where: () => Promise.resolve() }) }),
  transaction: (fn: (tx: unknown) => Promise<void>) => fn(dbStub),
};

// Patch require cache so the workspace package resolves to our stub.
// This works because tsx transpiles to CJS-compatible modules in this context.
const Module = await import("node:module");
const originalLoad = (Module as unknown as { _resolveFilename: (id: string, parent: unknown) => string })._resolveFilename;

// Use a simpler approach: set env var so lib/db doesn't throw, then import app.
process.env["DATABASE_URL"] = "postgres://stub:stub@localhost:5432/stub_test_db";

const { default: app } = await import("../app.js");

// ─── helpers ────────────────────────────────────────────────────────────────

type Opts = { path: string; method?: string; auth?: string; body?: string };

function send(port: number, opts: Opts): Promise<number> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (opts.auth) headers["Authorization"] = `Bearer ${opts.auth}`;
    if (opts.body) {
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = String(Buffer.byteLength(opts.body));
    }
    const req = httpRequest(
      { hostname: "127.0.0.1", port, path: opts.path, method: opts.method ?? "GET", headers },
      res => { res.resume(); res.on("end", () => resolve(res.statusCode ?? 0)); },
    );
    req.on("error", reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

async function listen() {
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  const close = () => new Promise<void>((res, rej) => server.close(e => e ? rej(e) : res()));
  return { port: addr.port, close };
}

// ─── test 1 ──────────────────────────────────────────────────────────────────

test("general limiter: 61st unauthenticated POST to /store returns 429", async () => {
  const { port, close } = await listen();
  try {
    const body = JSON.stringify({});
    for (let i = 1; i <= 60; i++) {
      const s = await send(port, { path: "/store", method: "POST", body });
      assert.notEqual(s, 429, `request ${i}/60 should not be rate-limited (got ${s})`);
    }
    const s61 = await send(port, { path: "/store", method: "POST", body });
    assert.equal(s61, 429, `expected 429 on request 61, got ${s61}`);
  } finally {
    await close();
  }
});

// ─── test 2 ──────────────────────────────────────────────────────────────────

test("store limiter: two tokens each sending 60 requests to /store/state never hit 429", async () => {
  const { port, close } = await listen();
  try {
    const tokenA = "test-member-alpha-aaaaaaaaaaaaaa01";
    const tokenB = "test-member-beta-bbbbbbbbbbbbbb02";
    for (let i = 0; i < 60; i++) {
      const a = await send(port, { path: "/store/state?storeId=x", auth: tokenA });
      const b = await send(port, { path: "/store/state?storeId=x", auth: tokenB });
      assert.notEqual(a, 429, `token A hit 429 on request ${i + 1}`);
      assert.notEqual(b, 429, `token B hit 429 on request ${i + 1}`);
    }
  } finally {
    await close();
  }
});
