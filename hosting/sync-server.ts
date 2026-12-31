import { tables, key, type Change, type Remote } from "../src/sync/core";
type Result = { meta?: { changes?: number }; results?: Record<string, unknown>[] };
export interface Statement {
  bind(...params: (string | number | null)[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all(): Promise<Result>;
  run(): Promise<Result>;
}
export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<Result[]>;
}
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => json({ error }, status);
function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
    random = crypto.getRandomValues(new Uint8Array(6));
  let code = "";
  for (const n of random) code += chars[n & 31];
  return code;
}
const groupOK = (x: unknown): x is string => typeof x === "string" && /^[a-f0-9-]{36}$/.test(x);
const knownTable = (x: unknown) => tables.includes(x as (typeof tables)[number]);
const safeID = (s: unknown): s is string =>
  typeof s === "string" && s.length > 0 && s.length <= 8192;
async function allowed(db: Database, owner: string, action: string) {
  const bucket = Math.floor(Date.now() / 300000);
  const row = await db
    .prepare(
      "INSERT INTO sync_rate(owner,action,bucket,count) VALUES(?,?,?,1) ON CONFLICT(owner,action,bucket) DO UPDATE SET count=count+1 RETURNING count",
    )
    .bind(owner, action, bucket)
    .first<{ count: number }>();
  return (row?.count ?? 999) <= 20;
}
async function makePair(db: Database, owner: string, group: string) {
  const expires = Date.now() + 10 * 60_000;
  // Invalidate previously generated codes and remove expired invitations.
  await db
    .prepare("DELETE FROM sync_codes WHERE (group_id=? AND owner=?) OR expires_at<?")
    .bind(group, owner, Date.now())
    .run();
  for (let i = 0; i < 8; i++) {
    const code = makeCode();
    const res = await db
      .prepare("INSERT OR IGNORE INTO sync_codes(code,group_id,owner,expires_at) VALUES(?,?,?,?)")
      .bind(code, group, owner, expires)
      .run();
    if (res.meta?.changes === 1) return { group, code, expires };
  }
  throw Error("code collision");
}
export async function syncRoute(req: Request, db: Database | undefined, owner: string | null) {
  if (!owner) return fail("Hãy đăng nhập tài khoản ChatGPT của bạn.", 401);
  if (!db) return fail("Kho đồng bộ chưa được cấu hình.", 503);
  if (req.method !== "POST") return fail("Method not allowed", 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return fail("Origin không hợp lệ.", 403);
  const action = new URL(req.url).pathname.split("/").pop();
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > 1_500_000) return fail("Gói đồng bộ quá lớn.", 413);
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object") return fail("Dữ liệu không hợp lệ.");
    if (action === "join") {
      if (!(await allowed(db, owner, "join"))) return fail("Thử lại sau 5 phút.", 429);
      const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
      if (!/^[A-Z0-9]{6}$/.test(code)) return fail("Nhập đúng 6 ký tự.");
      const row = await db
        .prepare(
          "DELETE FROM sync_codes WHERE owner=? AND code=? AND expires_at>? RETURNING group_id",
        )
        .bind(owner, code, Date.now())
        .first<{ group_id: string }>();
      return row
        ? json({ group: row.group_id })
        : fail("Mã không đúng, đã dùng hoặc hết hạn.", 404);
    }
    if (action === "create") {
      if (!(await allowed(db, owner, "pair"))) return fail("Thử lại sau 5 phút.", 429);
      const group = crypto.randomUUID();
      await db
        .prepare("INSERT INTO sync_groups(id,owner,created_at) VALUES(?,?,?)")
        .bind(group, owner, Date.now())
        .run();
      return json(await makePair(db, owner, group));
    }
    const group = body.group;
    if (
      !groupOK(group) ||
      !(await db
        .prepare("SELECT id FROM sync_groups WHERE id=? AND owner=?")
        .bind(group, owner)
        .first())
    )
      return fail("Thiết bị chưa kết nối hoặc không có quyền.", 403);
    if (action === "code") {
      if (!(await allowed(db, owner, "pair"))) return fail("Thử lại sau 5 phút.", 429);
      return json(await makePair(db, owner, group));
    }
    if (action === "pull") {
      const c = body.cursor;
      if (c !== null && (!Array.isArray(c) || c.length !== 2 || !knownTable(c[0]) || !safeID(c[1])))
        return fail("Con trỏ không hợp lệ.");
      const res = await db
        .prepare(
          "SELECT table_name,row_id,data,version FROM sync_rows WHERE group_id=? AND (table_name>? OR (table_name=? AND row_id>?)) ORDER BY table_name,row_id LIMIT 101",
        )
        .bind(group, c?.[0] ?? "", c?.[0] ?? "", c?.[1] ?? "")
        .all();
      const rawRows = res.results ?? [],
        taken = rawRows.slice(0, 100);
      const rows = taken.map((r) => ({
        table: r.table_name,
        id: r.row_id,
        data: r.data === null ? null : JSON.parse(r.data as string),
        version: r.version,
      })) as Remote[];
      const last = rows.at(-1);
      return json({ rows, next: rawRows.length > 100 && last ? [last.table, last.id] : null });
    }
    if (action === "push") {
      const changes: Change[] = body.changes;
      if (!Array.isArray(changes) || changes.length > 30) return fail("Gói thay đổi không hợp lệ.");
      const ids = new Set<string>();
      for (const r of changes) {
        if (
          !r ||
          !knownTable(r.table) ||
          !safeID(r.id) ||
          !(r.baseVersion === null || groupOK(r.baseVersion)) ||
          ids.has(key(r))
        )
          return fail("Bản ghi không hợp lệ.");
        ids.add(key(r));
        if (
          r.data !== null &&
          (typeof r.data !== "object" ||
            Array.isArray(r.data) ||
            r.data[r.table === "progress" ? "trackId" : r.table === "courses" ? "key" : "id"] !==
              r.id ||
            new TextEncoder().encode(JSON.stringify(r.data)).length > 200000)
        )
          return fail("Nội dung bản ghi không hợp lệ hoặc quá dài.");
      }
      if (!changes.length) return json({ conflicts: [] });
      const results = await db.batch(
        changes.map((r) => {
          const data = r.data === null ? null : JSON.stringify(r.data),
            version = crypto.randomUUID();
          if (r.baseVersion === null)
            return db
              .prepare(
                "INSERT OR IGNORE INTO sync_rows(group_id,table_name,row_id,data,version) VALUES(?,?,?,?,?)",
              )
              .bind(group, r.table, r.id, data, version);
          return db
            .prepare(
              "UPDATE sync_rows SET data=?,version=? WHERE group_id=? AND table_name=? AND row_id=? AND version=?",
            )
            .bind(data, version, group, r.table, r.id, r.baseVersion);
        }),
      );
      return json({
        conflicts: changes.filter((_, i) => results[i]?.meta?.changes !== 1).map(key),
      });
    }
    return fail("Không tìm thấy chức năng.", 404);
  } catch (error) {
    console.error("sync request failed", error instanceof Error ? error.message : "unknown");
    return fail("Máy chủ không hoàn tất đồng bộ. Thử lại.", 500);
  }
}
