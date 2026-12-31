import { tables } from "./core";
export type Pack = Record<string, Record<string, unknown>[]>;
export function parsePack(input: unknown): Pack {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Dữ liệu không hợp lệ.");
  const pack = input as Pack;
  for (const table of tables) {
    const rows = pack[table],
      id = table === "courses" ? "key" : table === "progress" ? "trackId" : "id";
    if (
      !Array.isArray(rows) ||
      rows.some(
        (r) =>
          !r ||
          typeof r !== "object" ||
          Array.isArray(r) ||
          typeof r[id] !== "string" ||
          !r[id] ||
          (r[id] as string).length > 8192,
      )
    )
      throw Error("Dữ liệu không hợp lệ.");
  }
  return Object.fromEntries(tables.map((t) => [t, pack[t]]));
}
