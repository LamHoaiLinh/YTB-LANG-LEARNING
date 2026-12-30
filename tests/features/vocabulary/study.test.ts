import test from "node:test";
import assert from "node:assert/strict";
import { applyGrade, getDueEntries, lookupUrl } from "../../../src/features/vocabulary/study";
test("Vietnamese lookup and Leitner scheduling", () => {
  assert.equal(new URL(lookupUrl("为什么", "zh-Hans")).searchParams.get("langpair"), "zh-CN|vi");
  const entry = { createdAt: 1 };
  const next = applyGrade(entry, "easy", 0);
  assert.equal(next.review?.dueAt, 259200000);
  assert.equal(getDueEntries([next], 42).length, 0);
  assert.equal(applyGrade(next, "again", 1).review?.dueAt, 600001);
  assert.equal(applyGrade(entry, "good", 0).review?.dueAt, 86400000);
});
