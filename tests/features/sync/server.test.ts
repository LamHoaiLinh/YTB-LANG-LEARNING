import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { syncRoute, type Database, type Statement } from "../../../hosting/sync-server";
test("Pair devices with one-time code, isolate owners and enforce update versions", async () => {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync("drizzle/0000_sync.sql", "utf8"));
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
    batch: async (items) => Promise.all(items.map((x) => x.run())),
  };
  async function call(action: string, data: object = {}, owner = "owner") {
    const r = await syncRoute(
      new Request("https://demo.test/api/sync/" + action, {
        method: "POST",
        body: JSON.stringify(data),
        headers: { origin: "https://demo.test" },
      }),
      db,
      owner,
    );
    return { status: r.status, ...(await r.json()) };
  }
  const a = await call("create");
  assert.match(a.code, /^[A-Z0-9]{6}$/);
  assert.equal((await call("join", { code: a.code }, "other")).status, 404);
  assert.equal((await call("join", { code: a.code })).group, a.group);
  assert.equal((await call("join", { code: a.code })).status, 404);
  const row = { table: "vocabulary", id: "x", data: { id: "x", word: "hello" }, baseVersion: null };
  assert.deepEqual((await call("push", { group: a.group, changes: [row] })).conflicts, []);
  const list = await call("pull", { group: a.group, cursor: null });
  assert.equal(list.rows[0].data.word, "hello");
  assert.equal((await call("pull", { group: a.group, cursor: null }, "other")).status, 403);
  assert.equal((await call("push", { group: a.group, changes: [row] })).conflicts.length, 1);
  const deleted = { ...row, data: null, baseVersion: list.rows[0].version };
  assert.equal((await call("push", { group: a.group, changes: [deleted] })).conflicts.length, 0);
  assert.equal((await call("pull", { group: a.group, cursor: null })).rows[0].data, null);
});
