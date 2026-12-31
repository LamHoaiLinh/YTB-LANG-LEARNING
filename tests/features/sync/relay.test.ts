import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import type { Database, Statement } from "../../../hosting/sync-server";
import { relay, cleanExpired } from "../../../hosting/relay";
import { tables } from "../../../src/sync/core";
const sql = new DatabaseSync(":memory:");
sql.exec(
  "PRAGMA foreign_keys = ON;" + readFileSync("hosting/migrations/0001_transfer.sql", "utf8"),
);
function prep(q: string): Statement {
  let args: (string | number | null)[] = [];
  const stmt = sql.prepare(q);
  return {
    bind(...p) {
      args = p;
      return this;
    },
    async first<T>() {
      return (stmt.get(...args) ?? null) as T | null;
    },
    async all() {
      return { results: stmt.all(...args) as Record<string, unknown>[] };
    },
    async run() {
      return { meta: { changes: Number(stmt.run(...args).changes) } };
    },
  };
}
const db: Database = {
  prepare: prep,
  async batch(stmts) {
    sql.exec("BEGIN");
    try {
      const result = [];
      for (const s of stmts) result.push(await s.run());
      sql.exec("COMMIT");
      return result;
    } catch (e) {
      sql.exec("ROLLBACK");
      throw e;
    }
  },
};
const secret = "test-secret";
const packet = {
  v: 1,
  pack: Object.fromEntries(
    tables.map((t) => [
      t,
      t === "vocabulary" ? [{ id: "test", word: "你好".repeat(150000) + "🌻".repeat(120000) }] : [],
    ]),
  ),
};
async function call(action: string, body: unknown, ip = "10.0.0.1", now = Date.now()) {
  const r = await relay(
    new Request("https://relay.test/api/transfer/" + action, {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "CF-Connecting-IP": ip },
    }),
    db,
    secret,
    action,
    now,
  );
  return { status: r.status, ...(await r.json()) };
}
test("one-time relay transfers multilingual data, denies replay and invalid packets, and cleans expired tickets", async () => {
  const start = Date.now();
  const sent = await call("send", packet, "10.0.0.1", start);
  assert.equal(sent.status, 200);
  assert.match(sent.code, /^[A-Z0-9]{6}$/);
  assert.equal((await call("receive", { code: "000000" }, "10.0.0.2", start)).status, 404);
  const received = await call("receive", { code: sent.code }, "10.0.0.2", start);
  assert.equal(received.status, 200);
  assert.deepEqual(received.pack, packet.pack);
  assert.equal((await call("receive", { code: sent.code }, "10.0.0.2", start)).status, 404);
  assert.equal((await call("send", { v: 1, pack: {} })).status, 400);
  const next = await call("send", packet, "10.0.0.3", start);
  await cleanExpired(db, next.expires + 1);
  assert.equal(
    (await call("receive", { code: next.code }, "10.0.0.4", next.expires + 1)).status,
    404,
  );
  assert.equal(sql.prepare("select count(*) as n from transfer_part").get()?.n, 0);
});
