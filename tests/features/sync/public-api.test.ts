import test from "node:test";
import assert from "node:assert/strict";
import worker from "../../../hosting/public-worker";
const origin = "https://lamhoailinh.github.io",
  env = { TRACK_TOKEN_SECRET: "test-secret" };
function request(path: string, method: string, data?: unknown, source = origin) {
  return new Request("https://worker.test" + path, {
    method,
    headers: {
      origin: source,
      "Content-Type": "application/json",
      "CF-Connecting-IP": "198.51.100.1",
    },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
}
test("independent API accepts Pages CORS, uses original caption service without login, and excludes private sync", async () => {
  const preflight = await worker.fetch(request("/api/youtube/transcript/fetch", "OPTIONS"), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  const denied = await worker.fetch(
    request("/api/youtube/transcript/fetch", "OPTIONS", undefined, "https://bad.test"),
    env,
  );
  assert.equal(denied.status, 403);
  assert.equal((await worker.fetch(request("/api/sync/create", "POST", {}), env)).status, 404);
  const originalFetch = global.fetch;
  try {
    const mock = {
      videoDetails: { title: "Practice", lengthSeconds: "20" },
      captions: {
        playerCaptionsTracklistRenderer: {
          captionTracks: [
            {
              baseUrl: "https://www.youtube.com/api/timedtext?v=FRI78tq9Eik&lang=en",
              languageCode: "en",
              name: { simpleText: "English" },
            },
          ],
        },
      },
    };
    global.fetch = async () => new Response(JSON.stringify(mock), { status: 200 });
    const metadata = await worker.fetch(
      request("/api/youtube/transcript/fetch", "POST", {
        url: "https://www.youtube.com/watch?v=FRI78tq9Eik",
      }),
      env,
    );
    assert.equal(metadata.status, 200);
    assert.equal(metadata.headers.get("Access-Control-Allow-Origin"), origin);
    const info = await metadata.json();
    global.fetch = async () =>
      Response.json({
        events: [
          { tStartMs: 0, dDurationMs: 1500, segs: [{ utf8: "Hello from a mock caption." }] },
        ],
      });
    const result = await worker.fetch(
      request("/api/youtube/transcript/segments", "POST", {
        videoId: info.videoId,
        trackToken: info.defaultTrackToken,
      }),
      env,
    );
    assert.equal(result.status, 200);
    assert.equal((await result.json()).segments[0].text, "Hello from a mock caption.");
  } finally {
    global.fetch = originalFetch;
  }
});
