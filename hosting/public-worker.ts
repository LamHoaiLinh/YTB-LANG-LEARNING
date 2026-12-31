import { transcript, playlist } from "./transcript-api";
import { relay, cleanExpired } from "./relay";
import type { Database } from "./sync-server";
type Env = {
  DB?: Database;
  TRACK_TOKEN_SECRET?: string;
  YOUTUBE_API_KEY?: string;
  APP_ORIGIN?: string;
};
const DEFAULT_ORIGIN = "https://lamhoailinh.github.io";
function cors(res: Response, origin: string | null, allowed: string) {
  const headers = new Headers(res.headers);
  if (origin === allowed) {
    headers.set("Access-Control-Allow-Origin", allowed);
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Vary", "Origin");
  }
  return new Response(res.body, { status: res.status, headers });
}
export default {
  async fetch(req: Request, env: Env) {
    const path = new URL(req.url).pathname,
      origin = req.headers.get("Origin"),
      allowed = env.APP_ORIGIN || DEFAULT_ORIGIN;
    if (origin && origin !== allowed)
      return Response.json({ error: "Origin không hợp lệ." }, { status: 403 });
    if (req.method === "OPTIONS") return cors(new Response(null, { status: 204 }), origin, allowed);
    let result: Response;
    if (path === "/api/health")
      result = Response.json({
        ok: true,
        transcript: !!env.TRACK_TOKEN_SECRET,
        transfer: !!env.DB && !!env.TRACK_TOKEN_SECRET,
      });
    else if (
      path === "/api/youtube/transcript/fetch" ||
      path === "/api/youtube/transcript/segments"
    )
      result = await transcript(req, env, path, req.headers.get("CF-Connecting-IP"));
    else if (path === "/api/playlist") result = await playlist(req, env);
    else if (path.startsWith("/api/transfer/"))
      result = await relay(req, env.DB, env.TRACK_TOKEN_SECRET, path.split("/").pop() || "");
    else if (path === "/api/proxy-health")
      result = Response.json({
        status: "ok",
        proxyConfigured: false,
        checkedAt: new Date().toISOString(),
        cached: false,
        latencyMs: null,
        httpStatus: 200,
      });
    else result = Response.json({ error: "Không tìm thấy" }, { status: 404 });
    return cors(result, origin, allowed);
  },
  async scheduled(_event: unknown, env: Env) {
    if (env.DB) await cleanExpired(env.DB);
  },
};
