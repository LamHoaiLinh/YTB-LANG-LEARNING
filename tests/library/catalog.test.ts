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
import { matchesLanguage, lessonPrompt } from "../../src/lab/lesson";
test("Match regional captions and generate timed lesson prompts", () => {
  assert.ok(matchesLanguage("zh-Hans", "zh"));
  assert.ok(!matchesLanguage("en", "es"));
  assert.ok(matchesLanguage("en-GB", "en"));
  assert.match(lessonPrompt("abc", "es"), /abc.*es.*SRT/s);
});
import { validCues } from "../../src/lab/lesson";
test("Reject empty or invalid cached captions", () => {
  assert.ok(!validCues([]));
  assert.ok(!validCues([{ startMs: 2, endMs: 1, text: "hello" }]));
  assert.ok(validCues([{ startMs: 0, endMs: 300, text: "你好" }]));
});
import { preferredTracks } from "../../src/lab/lesson";
test("Prefer simplified Chinese captions over generic romanization", () => {
  assert.equal(
    preferredTracks([{ languageCode: "zh" }, { languageCode: "zh-Hans" }], "zh")[0].languageCode,
    "zh-Hans",
  );
});
import { readLessons } from "../../src/lab/lesson";
test("Validate private library before installing", () => {
  assert.throws(() => readLessons({}, ["abcdefghijk"]));
  assert.throws(() => readLessons({ abcdefghijk: [[3, 1, "x"]] }, ["abcdefghijk"]));
  assert.equal(
    readLessons({ abcdefghijk: [[1, 2, "x"]] }, ["abcdefghijk"]).abcdefghijk[0].text,
    "x",
  );
});
