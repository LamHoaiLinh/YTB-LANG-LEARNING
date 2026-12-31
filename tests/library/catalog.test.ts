import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../../hosting/catalog";
test("Library offers sixty unique graded videos with practice", () => {
  const rows = Object.values(catalog).flat();
  assert.equal(new Set(rows.map((r) => r.id)).size, 60);
  for (const lessons of Object.values(catalog)) {
    assert.equal(lessons.length, 20);
    for (const r of lessons) {
      assert.match(r.id, /^[\w-]{11}$/);
      assert.ok(r.title && r.phrase.includes(" "));
    }
  }
});
