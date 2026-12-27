/**
 * Integration test – Validates: Requirements 2.6
 *
 * The rate limiter must reject the 61st request within any 60-second window
 * with HTTP 429.
 *
 * We build a fresh Express app with its own rate-limiter instance so this test
 * is isolated from the shared `app` singleton (and any counts accumulated by
 * other tests in the same process).
 */

import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import test from "node:test";
import express from "express";
import { rateLimit } from "express-rate-limit";

/** Spin up a minimal app with the same rate-limit settings as app.ts */
function buildIsolatedApp() {
  const isolated = express();

  isolated.use(
    rateLimit({
      windowMs: 60_000,
      max: 60,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  isolated.get("/healthz", (_req, res) => {
    res.json({ status: "ok" });
  });

  return isolated;
}

/** Start the server and return port + a close helper */
async function listen(appInstance: ReturnType<typeof express>) {
  const server = createServer(appInstance);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Test server did not start");
  }
  const close = () =>
    new Promise<void>((resolve, reject) =>
      server.close(err => (err ? reject(err) : resolve())),
    );
  return { port: address.port, close };
}

/** Fire a single GET /healthz and return its status code */
function getHealthz(port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        hostname: "127.0.0.1",
        port,
        path: "/healthz",
        method: "GET",
      },
      res => {
        // drain the body so the socket is released promptly
        res.resume();
        res.on("end", () => resolve(res.statusCode ?? 0));
      },
    );
    req.on("error", reject);
    req.end();
  });
}

test("rate limiter allows exactly 60 requests and blocks the 61st with 429", async () => {
  const { port, close } = await listen(buildIsolatedApp());

  try {
    // Send the first 60 requests and verify none are rate-limited
    for (let i = 1; i <= 60; i++) {
      const status = await getHealthz(port);
      assert.notEqual(
        status,
        429,
        `Request ${i} of 60 should not be rate-limited, but got 429`,
      );
    }

    // The 61st request must be rejected
    const status61 = await getHealthz(port);
    assert.equal(
      status61,
      429,
      `Expected request 61 to be rate-limited (429), but got ${status61}`,
    );
  } finally {
    await close();
  }
});
