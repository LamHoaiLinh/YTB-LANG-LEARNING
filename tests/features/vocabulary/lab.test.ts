import test from "node:test";
import assert from "node:assert/strict";
import { semanticGroups, groups, grammar, words, score } from "../../../src/lab/core";
test("Merge fragments, validate grammar and compare dictation", () => {
  const parts = ["I want to", "study.", "Hi!"].map((text, i) => ({
    text,
    startMs: i * 1000,
    endMs: i * 1000 + 900,
  }));
  assert.equal(groups(parts)[0].text, "I want to study.");
  assert.equal(groups(parts).length, 2);
  assert.equal(semanticGroups(parts, [2, 3]).length, 2);
  assert.throws(() => semanticGroups(parts, [2, 1]));
  const tasks = Array.from({ length: 10 }, (_, i) => ({
    q: String(i),
    a: "a",
    level: i < 3 ? "easy" : i < 6 ? "medium" : "hard",
  }));
  assert.equal(grammar(JSON.stringify([{ name: "a", note: "b", tasks }]))[0].tasks.length, 10);
  assert.equal(score("Hello, world!", "hello world"), true);
  assert.ok(words("我学习中文", "zh").length > 1);
  assert.throws(() => grammar("[]"));
  assert.throws(() => grammar('[{"name":"a","note":"b","tasks":[]}]'));
});
