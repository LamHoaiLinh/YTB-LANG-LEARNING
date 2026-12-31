import test from "node:test";
import assert from "node:assert/strict";
import { planSync, fingerprint } from "../../../src/sync/core";
test("Sync merges devices, propagates deletion and protects concurrent edits", () => {
  const a = { table: "vocabulary" as const, id: "a", data: { id: "a", word: "one" } };
  const b = { table: "vocabulary" as const, id: "b", data: { id: "b", word: "two" } };
  const cloud = [{ ...a, version: "v1" }];
  let p = planSync([b], cloud, []);
  assert.deepEqual(
    p.push.map((x) => x.id),
    ["b"],
  );
  assert.deepEqual(
    p.pull.map((x) => x.id),
    ["a"],
  );
  p = planSync([], cloud, [{ table: a.table, id: a.id, hash: fingerprint(a.data) }]);
  assert.equal(p.push[0].data, null);
  p = planSync(
    [{ ...a, data: { id: "a", word: "updated" } }],
    [{ ...a, version: "v2", data: { id: "a", word: "remote" } }],
    [{ table: a.table, id: a.id, hash: fingerprint(a.data) }],
  );
  assert.equal(p.push[0].baseVersion, "v2");
  p = planSync([a], [{ ...a, version: "v2", data: null }], []);
  assert.equal(p.pull[0].data, null);
});
