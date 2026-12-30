import { z } from "zod";
export function groups<T extends { text: string; startMs: number; endMs: number }>(arr: T[]) {
  const out: T[] = [];
  for (const s of arr) {
    const p = out.at(-1);
    if (
      p &&
      !/[.!?。！？…]["”’」]?$/u.test(p.text.trim()) &&
      s.startMs - p.endMs < 1100 &&
      s.endMs - p.startMs <= 13000 &&
      p.text.length + s.text.length < 160
    ) {
      p.text += (/[\p{Script=Han}\p{Script=Hiragana}]$/u.test(p.text) ? "" : " ") + s.text;
      p.endMs = Math.max(p.endMs, s.endMs);
    } else out.push({ ...s });
  }
  return out;
}
export function words(text: string, lang: string) {
  return Array.from(
    new Intl.Segmenter(lang.replaceAll("_", "-").split("-")[0] || "en", {
      granularity: "word",
    }).segment(text),
  )
    .filter((x) => x.isWordLike)
    .map((x) => x.segment);
}
const norm = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
export const score = (a: string, b: string) => !!norm(a) && norm(a) === norm(b);
const str = z.string().trim().min(1);
const schema = z
  .array(
    z.object({
      name: str,
      note: str,
      tasks: z
        .array(z.object({ q: str, a: str, level: z.enum(["easy", "medium", "hard"]) }))
        .length(10)
        .refine(
          (t) =>
            new Set(t.map((x) => x.q)).size === 10 &&
            t.filter((x) => x.level === "easy").length === 3 &&
            t.filter((x) => x.level === "medium").length === 3,
        ),
    }),
  )
  .min(1);
export function grammar(raw: string) {
  return schema.parse(JSON.parse(raw.trim().replace(/^\x60{3}(json)?|\x60{3}$/gi, "")));
}
export function speak(text: string, lang: string) {
  if (!window.speechSynthesis) return alert("Thiết bị chưa hỗ trợ đọc văn bản");
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  speechSynthesis.speak(u);
}

export function semanticGroups<T extends { text: string; endMs: number }>(
  lines: T[],
  ends: number[],
) {
  if (!Array.isArray(ends) || ends.at(-1) !== lines.length) throw Error("Incomplete");
  let start = 0;
  return ends.map((end) => {
    if (!Number.isInteger(end) || end <= start || end > lines.length) throw Error("Bad boundaries");
    const block = lines.slice(start, end);
    start = end;
    return {
      ...block[0],
      text: block
        .map((x) => x.text)
        .join(" ")
        .replace(/(\p{Script=Han}) (?=\p{Script=Han})/gu, "$1"),
      endMs: block.at(-1)!.endMs,
    };
  });
}
