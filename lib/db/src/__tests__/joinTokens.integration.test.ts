/**
 * Integration test: join_tokens round-trip persistence.
 *
 * Validates: Requirements 2.1 — Token persistence across restarts.
 *
 * Run conditions:
 *   - Requires DATABASE_URL to point to a reachable PostgreSQL instance.
 *   - When DATABASE_URL is absent the test suite is skipped automatically.
 *
 * Usage:
 *   DATABASE_URL=postgres://user:pass@localhost:5432/testdb \
 *     node --import tsx --test src/__tests__/joinTokens.integration.test.ts
 */

import assert from "node:assert/strict";
import test from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import pg from "pg";
import { joinTokensTable } from "../schema/index.js";

const { Pool } = pg;

const DATABASE_URL = process.env["DATABASE_URL"];

// ---------------------------------------------------------------------------
// Helper: apply the join_tokens DDL if the table does not yet exist.
// This makes the test self-contained against a fresh schema.
// ---------------------------------------------------------------------------
async function ensureTable(pool: InstanceType<typeof Pool>): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "join_tokens" (
      "token_hash" text PRIMARY KEY NOT NULL,
      "store_id"   text NOT NULL,
      "host"       text NOT NULL,
      "port"       integer NOT NULL,
      "expires_at" integer NOT NULL
    )
  `);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test("join_tokens round-trip: insert, reconnect, select by tokenHash", {
  skip: DATABASE_URL == null
    ? "DATABASE_URL is not set — skipping integration test (set it to run against a real Postgres instance)"
    : false,
}, async () => {
  if (DATABASE_URL == null) return; // TypeScript guard; skip condition above already handles this

  // ---- Phase 1: connect, ensure schema, insert a row ----
  const pool1 = new Pool({ connectionString: DATABASE_URL });
  await ensureTable(pool1);

  const db1 = drizzle(pool1, { schema: { joinTokensTable } });

  const testRow = {
    tokenHash: "test-hash-abc123",
    storeId:   "store-xyz",
    host:      "192.168.1.42",
    port:      8080,
    expiresAt: Math.floor(Date.now() / 1000) + 3600, // 1 hour from now
  } as const;

  // Clean up any leftover row from a previous failed run.
  await db1.delete(joinTokensTable).where(eq(joinTokensTable.tokenHash, testRow.tokenHash));

  await db1.insert(joinTokensTable).values(testRow);

  // ---- Phase 2: close the pool (simulate a server restart) ----
  await pool1.end();

  // ---- Phase 3: re-open with a brand-new Pool ----
  const pool2 = new Pool({ connectionString: DATABASE_URL });
  const db2 = drizzle(pool2, { schema: { joinTokensTable } });

  // ---- Phase 4: query by tokenHash ----
  const rows = await db2
    .select()
    .from(joinTokensTable)
    .where(eq(joinTokensTable.tokenHash, testRow.tokenHash));

  // ---- Phase 5: assert the row is present and all fields match ----
  assert.equal(rows.length, 1, "Expected exactly one row to be returned");

  const fetched = rows[0]!;
  assert.equal(fetched.tokenHash, testRow.tokenHash, "tokenHash must match");
  assert.equal(fetched.storeId,   testRow.storeId,   "storeId must match");
  assert.equal(fetched.host,      testRow.host,       "host must match");
  assert.equal(fetched.port,      testRow.port,       "port must match");
  assert.equal(fetched.expiresAt, testRow.expiresAt,  "expiresAt must match");

  // ---- Cleanup: remove the test row so reruns stay clean ----
  await db2.delete(joinTokensTable).where(eq(joinTokensTable.tokenHash, testRow.tokenHash));

  await pool2.end();
});
