import test from "node:test";
import assert from "node:assert/strict";
import { validateBackendOrigin, resolveApiUrl } from "../../src/lib/backend";
test("Pages accepts only a configured HTTPS origin and directs API requests to it", () => {
  assert.equal(validateBackendOrigin("https://api.example.org/"), "https://api.example.org");
  for (const input of [
    "http://api.example.org",
    "https://api.example.org/path",
    "https://name:pass@api.example.org",
    "https://api.example.org/?secret=x",
    "javascript:alert(1)",
  ])
    assert.equal(validateBackendOrigin(input), "");
  assert.equal(
    resolveApiUrl("/api/youtube/transcript/fetch", true, "https://api.example.org"),
    "https://api.example.org/api/youtube/transcript/fetch",
  );
  assert.equal(
    resolveApiUrl("/api/youtube/transcript/fetch", false, ""),
    "/api/youtube/transcript/fetch",
  );
  assert.throws(() => resolveApiUrl("/api/youtube/transcript/fetch", true, ""));
  assert.throws(() => resolveApiUrl("//external.test/api", false, ""));
});
