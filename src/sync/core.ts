import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
export const tables = [
  "videos",
  "tracks",
  "segments",
  "progress",
  "vocabulary",
  "practiceSessions",
  "studySessions",
  "courses",
] as const;
export type TableName = (typeof tables)[number];
export type Row = { table: TableName; id: string; data: Record<string, unknown> | null };
export type Remote = Row & { version: string };
export type Baseline = { table: TableName; id: string; hash: string };
export type Change = Row & { baseVersion: string | null };
export const key = (r: { table: TableName; id: string }) => JSON.stringify([r.table, r.id]);
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v !== null && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v)
        .filter(([, x]) => x !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, x]) => [k, canonical(x)]),
    );
  return v;
}
export const fingerprint = (data: Row["data"]) =>
  data === null
    ? "deleted"
    : bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(canonical(data)))));
export function planSync(local: Row[], remote: Remote[], baseline: Baseline[]) {
  const l = new Map(local.map((r) => [key(r), r])),
    r = new Map(remote.map((x) => [key(x), x])),
    b = new Map(baseline.map((x) => [key(x), x.hash]));
  const push: Change[] = [],
    pull: Remote[] = [];
  for (const k of new Set([...l.keys(), ...r.keys(), ...b.keys()])) {
    const current = l.get(k),
      cloud = r.get(k),
      prev = b.get(k),
      localHash = fingerprint(current?.data ?? null),
      remoteHash = fingerprint(cloud?.data ?? null);
    if (localHash === remoteHash) continue;
    // First join: preserve non-overlapping local records; for overlap the cloud copy wins.
    const changed = prev === undefined ? !!current && !cloud : prev !== localHash;
    if (changed) {
      const [table, id] = JSON.parse(k);
      push.push({ table, id, data: current?.data ?? null, baseVersion: cloud?.version ?? null });
    } else if (cloud) pull.push(cloud);
  }
  return { push, pull };
}
