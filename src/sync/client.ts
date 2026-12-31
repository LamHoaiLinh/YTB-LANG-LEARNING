import { db } from "@/features/storage/db";
import {
  tables,
  key,
  fingerprint,
  planSync,
  type Row,
  type Remote,
  type Change,
  type Baseline,
} from "./core";
import type { CourseRecord } from "@/types/models";
const GROUP = "lhl-sync-group-v1";
export const readGroup = () => localStorage.getItem(GROUP) || "";
export const writeGroup = (v: string) =>
  v ? localStorage.setItem(GROUP, v) : localStorage.removeItem(GROUP);
const idOf = (t: Row["table"], r: Record<string, unknown>) =>
  String(r[t === "progress" ? "trackId" : t === "courses" ? "key" : "id"]);
export async function api<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch("/api/sync/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    cache: "no-store",
  });
  const data = await r.json().catch(() => ({ error: "Máy chủ đồng bộ không khả dụng." }));
  if (!r.ok) throw Error(data.error || "Đồng bộ thất bại");
  return data;
}
export async function migrateCourses() {
  const raw = localStorage.getItem("lhl-courses");
  if (!raw) return;
  try {
    const list = JSON.parse(raw) as CourseRecord[];
    if (Array.isArray(list))
      await db.transaction("rw", db.courses, async () => {
        for (const c of list)
          if (c.key && Array.isArray(c.lessons) && !(await db.courses.get(c.key)))
            await db.courses.put(c);
      });
    localStorage.removeItem("lhl-courses");
  } catch {
    /* keep legacy copy */
  }
}
async function snapshot(): Promise<Row[]> {
  await migrateCourses();
  return (
    await db.transaction(
      "r",
      tables.map((t) => db.table(t)),
      async () =>
        Promise.all(
          tables.map(async (table) =>
            (await db.table(table).toArray()).map((data: Record<string, unknown>) => ({
              table,
              id: idOf(table, data),
              data,
            })),
          ),
        ),
    )
  ).flat();
}
async function remoteRows(group: string) {
  const rows: Remote[] = [];
  let cursor: [string, string] | null = null;
  do {
    const page: { rows: Remote[]; next: [string, string] | null } = await api("pull", {
      group,
      cursor,
    });
    rows.push(...page.rows);
    cursor = page.next;
  } while (cursor);
  return rows;
}
async function applyRows(
  group: string,
  original: Map<string, Row>,
  latest: Remote[],
  changed: Set<string>,
  baseline: Map<string, string>,
) {
  let updates = 0;
  // Store the base of each record, and only apply remote content if nothing changed locally during the request.
  await db.transaction("rw", [...tables.map((t) => db.table(t)), db.syncMeta], async () => {
    for (const row of latest) {
      const k = key(row),
        previous = original.get(k);
      const current = (await db.table(row.table).get(row.id)) as
        | Record<string, unknown>
        | undefined;
      const hash = fingerprint(current ?? null),
        originalHash = fingerprint(previous?.data ?? null),
        remoteHash = fingerprint(row.data);
      if (hash === originalHash && !changed.has(k) && hash !== remoteHash) {
        updates++;
        if (row.data === null) await db.table(row.table).delete(row.id);
        else await db.table(row.table).put(row.data);
      }
      // If the user changed it while syncing, the next sync will detect that local edit against the remote hash.
      if (baseline.get(k) !== remoteHash)
        await db.syncMeta.put({
          id: group + ":" + k,
          group,
          table: row.table,
          rowId: row.id,
          hash: remoteHash,
        });
    }
  });
  return updates;
}
let pending: Promise<number> | null = null;
export function synchronize(group: string) {
  if (pending) return pending;
  pending = run(group).finally(() => {
    pending = null;
  });
  return pending;
}
async function run(group: string) {
  const local = await snapshot(),
    original = new Map(local.map((r) => [key(r), r]));
  const baseline: Baseline[] = (await db.syncMeta.where("group").equals(group).toArray()).map(
    (x) => ({ table: x.table, id: x.rowId, hash: x.hash }),
  );
  const remote = await remoteRows(group),
    { push } = planSync(local, remote, baseline);
  const conflicts = new Set<string>();
  for (let i = 0; i < push.length; i += 30) {
    const changes: Change[] = push.slice(i, i + 30);
    const result = await api<{ conflicts: string[] }>("push", { group, changes });
    for (const k of result.conflicts) conflicts.add(k);
  }
  if (readGroup() !== group) throw Error("Đã ngắt kết nối.");
  // Fetch authoritative versions after any upload. No unconditional replacement of unsynced local edits.
  const latest = push.length ? await remoteRows(group) : remote;
  const updates = await applyRows(
    group,
    original,
    latest,
    conflicts,
    new Map(baseline.map((x) => [key(x), x.hash])),
  );
  if (conflicts.size) throw Error("Có thay đổi cùng lúc. Ứng dụng sẽ đồng bộ lại.");
  return updates;
}
