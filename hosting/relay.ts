import { hmac } from "@noble/hashes/hmac";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";
import { parsePack } from "../src/sync/pack";
import type { Database } from "./sync-server";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const TTL = 15 * 60_000,
  WINDOW = 5 * 60_000,
  MAX_BYTES = 8_000_000;
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => json({ error }, status);
const hash = (secret: string, value: string) =>
  bytesToHex(hmac(sha256, utf8ToBytes(secret), utf8ToBytes(value)));
export async function cleanExpired(db: Database, now = Date.now()) {
  await db.batch([
    db.prepare("DELETE FROM transfer_ticket WHERE expires<=?").bind(now),
    db.prepare("DELETE FROM transfer_limit WHERE bucket<?").bind(Math.floor(now / WINDOW) - 2),
  ]);
}
async function allowed(db: Database, scope: string, limit: number, now: number) {
  const r = await db
    .prepare(
      "INSERT INTO transfer_limit(scope,bucket,count) VALUES(?,?,1) ON CONFLICT(scope,bucket) DO UPDATE SET count=count+1 RETURNING count",
    )
    .bind(scope, Math.floor(now / WINDOW))
    .first<{ count: number }>();
  return (r?.count ?? Infinity) <= limit;
}
function code() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) => alphabet[v & 31]).join("");
}
function split(raw: string) {
  const result: string[] = [];
  for (let i = 0; i < raw.length; ) {
    let end = Math.min(i + 400000, raw.length);
    if (end < raw.length && /[\uD800-\uDBFF]/.test(raw[end - 1])) end--;
    result.push(raw.slice(i, end));
    i = end;
  }
  return result;
}
async function readBody(req: Request, max: number) {
  if (Number(req.headers.get("Content-Length") || 0) > max)
    throw new RangeError("Dữ liệu quá lớn.");
  const reader = req.body?.getReader();
  if (!reader) throw Error("Dữ liệu không hợp lệ.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new RangeError("Dữ liệu quá lớn.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}
export async function relay(
  req: Request,
  db: Database | undefined,
  secret: string | undefined,
  action: string,
  now = Date.now(),
) {
  if (!db || !secret) return fail("Máy chủ đồng bộ chưa cấu hình.", 503);
  if (req.method !== "POST") return fail("Method not allowed", 405);
  if (action !== "send" && action !== "receive") return fail("Không tìm thấy.", 404);
  try {
    const ip = req.headers.get("CF-Connecting-IP") || "unknown";
    await cleanExpired(db, now);
    const scope = hash(secret, action + ":" + ip);
    if (
      !(await allowed(db, scope, action === "send" ? 6 : 20, now)) ||
      !(await allowed(db, "global:" + action, action === "send" ? 150 : 1500, now))
    )
      return fail("Quá nhiều yêu cầu. Thử lại sau ít phút.", 429);
    const input = await readBody(req, action === "send" ? MAX_BYTES : 2000);
    if (action === "send") {
      let pack;
      try {
        if (input?.v !== 1) throw Error();
        pack = parsePack(input.pack);
      } catch {
        return fail("Bản sao lưu không hợp lệ.");
      }
      const raw = JSON.stringify({ v: 1, pack }),
        parts = split(raw);
      for (let attempt = 0; attempt < 5; attempt++) {
        const ticket = code(),
          id = crypto.randomUUID(),
          expires = now + TTL;
        try {
          await db.batch([
            db
              .prepare("INSERT INTO transfer_ticket(id,code_hash,expires) VALUES(?,?,?)")
              .bind(id, hash(secret, "code:" + ticket), expires),
            ...parts.map((p, i) =>
              db.prepare("INSERT INTO transfer_part(ticket,seq,data) VALUES(?,?,?)").bind(id, i, p),
            ),
          ]);
          return json({ code: ticket, expires });
        } catch (e) {
          if (!String(e).includes("UNIQUE")) throw e;
        }
      }
      return fail("Không tạo được mã. Thử lại.", 503);
    }
    const entered = typeof input?.code === "string" ? input.code.toUpperCase().trim() : "";
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(entered)) return fail("Mã không đúng hoặc đã hết hạn.", 404);
    const result = await db
      .prepare(
        "UPDATE transfer_ticket SET claimed=1 WHERE code_hash=? AND claimed=0 AND expires>? RETURNING id",
      )
      .bind(hash(secret, "code:" + entered), now)
      .first<{ id: string }>();
    if (!result) return fail("Mã không đúng, đã dùng hoặc hết hạn.", 404);
    const rows = await db
      .prepare("SELECT data FROM transfer_part WHERE ticket=? ORDER BY seq")
      .bind(result.id)
      .all();
    const content = (rows.results ?? []).map((r) => r.data).join("");
    if (!content) throw Error("No data");
    await db.prepare("DELETE FROM transfer_ticket WHERE id=?").bind(result.id).run();
    return new Response(content, {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (e) {
    if (e instanceof RangeError)
      return fail("Dữ liệu vượt 8 MB. Hãy chuyển bằng tệp sao lưu.", 413);
    if (e instanceof SyntaxError) return fail("Dữ liệu không hợp lệ.");
    return fail("Không thể đồng bộ lúc này. Dữ liệu trên máy vẫn còn.", 503);
  }
}
