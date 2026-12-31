import { assets } from "virtual:ytb-assets";
import { syncRoute, type Database } from "./sync-server";
import { json, playlist, transcript } from "./transcript-api";
interface Env {
  DB?: Database;
  TRACK_TOKEN_SECRET?: string;
  YOUTUBE_API_KEY?: string;
}
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const path = new URL(req.url).pathname,
      owner = req.headers.get("oai-authenticated-user-id");
    if (path.startsWith("/api/sync/")) return syncRoute(req, env.DB, owner);
    if (path === "/api/youtube/transcript/fetch" || path === "/api/youtube/transcript/segments")
      return transcript(req, env, path, owner);
    if (path === "/api/playlist" && req.method === "GET") return playlist(req, env);
    if (path === "/api/proxy-health")
      return json({
        status: "degraded",
        proxyConfigured: false,
        latencyMs: null,
        httpStatus: null,
        checkedAt: new Date().toISOString(),
        cached: false,
        error: "No proxy configured",
      });
    if (path === "/api/whisper" || path === "/api/group")
      return json(
        {
          error:
            "Tính năng này cần chạy máy chủ cục bộ. Có thể nhập phụ đề hoặc kết quả AI thủ công.",
        },
        503,
      );
    if (path === "/api/health")
      return json({ status: "ok", sync: !!env.DB, transcript: !!env.TRACK_TOKEN_SECRET });
    if (path.startsWith("/api/")) return json({ error: "Not found" }, 404);
    const asset = assets[path] || (!path.includes(".") ? assets["/"] : undefined);
    if (!asset) return new Response("Not found", { status: 404 });
    const body = asset.base64
      ? Uint8Array.from(atob(asset.body), (c) => c.charCodeAt(0))
      : asset.body;
    return new Response(body, {
      headers: {
        "Content-Type": asset.type,
        "Cache-Control": "no-cache",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
};
