import { assets } from "virtual:ytb-assets";
import { syncRoute, type Database } from "./sync-server";
import { fetchTranscriptMetadata, resolveTranscriptSegments } from "../src/server/youtube/service";
import { createRequestLogger } from "../src/server/logger";
import { toErrorResponse } from "../src/server/errors";
import { checkRateLimit, rateLimitHeaders } from "../src/server/rateLimit";
import { z } from "zod";
interface Env {
  DB?: Database;
  TRACK_TOKEN_SECRET?: string;
  YOUTUBE_API_KEY?: string;
}
function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}
async function playlist(req: Request, env: Env) {
  const id = new URL(req.url).searchParams.get("list");
  if (!id || !/^[-\w]{2,100}$/.test(id)) return json({ error: "Link playlist không hợp lệ" }, 400);
  if (!env.YOUTUBE_API_KEY)
    return json({ error: "Cần cấu hình YOUTUBE_API_KEY trên máy chủ để nhập playlist." }, 503);
  const lessons: { id: string; title: string }[] = [];
  let pageToken = "";
  try {
    do {
      const result = await fetch(
        "https://www.googleapis.com/youtube/v3/playlistItems?" +
          new URLSearchParams({
            part: "snippet",
            playlistId: id,
            key: env.YOUTUBE_API_KEY,
            maxResults: "50",
            pageToken,
          }),
        { signal: AbortSignal.timeout(15000) },
      );
      if (!result.ok) throw Error();
      const data = (await result.json()) as {
        items: { snippet: { title: string; resourceId: { videoId: string } } }[];
        nextPageToken?: string;
      };
      for (const { snippet: s } of data.items)
        if (s.resourceId.videoId && !["Private video", "Deleted video"].includes(s.title))
          lessons.push({ id: s.resourceId.videoId, title: s.title });
      pageToken = data.nextPageToken || "";
    } while (pageToken && lessons.length < 5000);
    if (!lessons.length) throw Error();
    return json({ lessons });
  } catch {
    return json({ error: "Không tải được danh sách playlist." }, 502);
  }
}
async function transcript(req: Request, env: Env, path: string, owner: string | null) {
  if (req.method !== "POST") return json({ message: "Method not allowed" }, 405);
  const requestId = crypto.randomUUID();
  const logger = createRequestLogger({ requestId, route: path });
  const limit = checkRateLimit((owner || "unknown") + ":" + path, 30, 60000);
  const headers = {
    ...rateLimitHeaders(limit),
    "Cache-Control": "no-store",
    "x-request-id": requestId,
  };
  if (!limit.allowed)
    return Response.json({ message: "Too many requests" }, { status: 429, headers });
  if (!env.TRACK_TOKEN_SECRET) return json({ message: "Máy chủ chưa cấu hình khóa phụ đề." }, 503);
  try {
    const common = { timeoutMs: 12000, trackTokenSecret: env.TRACK_TOKEN_SECRET, logger };
    const payload = await req.json();
    const result = path.endsWith("/fetch")
      ? await fetchTranscriptMetadata({
          ...common,
          ...z
            .object({
              url: z.string().trim().min(1),
              preferredLanguage: z.string().trim().min(2).max(16).optional().default("en"),
            })
            .parse(payload),
          trackTokenTtlSeconds: 3600,
        })
      : await resolveTranscriptSegments({
          ...common,
          ...z
            .object({
              videoId: z.string().trim().min(11).max(32),
              trackToken: z.string().trim().min(8),
            })
            .parse(payload),
        });
    return Response.json(result, { headers });
  } catch (e) {
    return toErrorResponse(e, requestId, headers);
  }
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
