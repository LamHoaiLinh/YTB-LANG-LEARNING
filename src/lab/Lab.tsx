"use client";
import { useState, useMemo, useEffect } from "react";
import { liveQuery } from "dexie";
import { db } from "@/features/storage/db";
import type { SegmentRecord as S, VocabularyRecord as V } from "@/types/models";
import { words, score, groups, semanticGroups } from "./core";
import { Exercises } from "./Exercises";
import { lookupUrl } from "@/features/vocabulary/study";
import { buildSegmentId } from "@/features/storage/ids";
import { useRouter } from "@/i18n/navigation";
export function Lab({
  s,
  all,
  lang,
  play,
  stop,
  patch,
  pick,
  mode,
  change,
}: {
  s: S;
  all: S[];
  lang: string;
  play: (count: number, gap: number) => void;
  stop: () => void;
  patch: (s: S) => void;
  pick: (w: string, i: number) => void;
  mode: string;
  change: (m: string) => void;
}) {
  const [count, n] = useState(3),
    [gap, g] = useState(2),
    [known, k] = useState<V[]>([]);
  const router = useRouter();
  useEffect(() => {
    const sub = liveQuery(() => db.vocabulary.toArray()).subscribe(k);
    return () => sub.unsubscribe();
  }, [all]);
  const suggestions = useMemo(() => {
    const freq = new Map<string, { i: number; count: number }>(),
      seen = new Set(known.map((v) => v.normalizedWord));
    for (const line of all)
      for (const w of words(line.text, lang)) {
        const key = w.toLowerCase();
        if (seen.has(key) || /^\d+$/.test(w)) continue;
        const item = freq.get(key) || { i: line.index, count: 0 };
        item.count++;
        freq.set(key, item);
      }
    return [...freq].sort((a, b) => b[1].count - a[1].count).slice(0, 20);
  }, [all, lang, known]);
  const [progress, P] = useState("");
  async function merge(ai = false) {
    const result: S[] = ai ? [] : groups(all);
    if (ai)
      for (let i = 0; i < all.length; i += 40) {
        P("Đang ghép " + (i + 1) + " / " + all.length);
        const part = all.slice(i, i + 40);
        const res = await fetch("/api/group", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(part.map((x) => x.text)),
        });
        result.push(...semanticGroups(part, (await res.json()).ends));
      }
    if (result.length === all.length) return alert("Không có đoạn phù hợp để ghép.");
    const t = await db.tracks.get(s.trackId);
    if (!t) return;
    const id = t.id + "-joined-" + Date.now();
    await db.transaction("rw", db.tracks, db.segments, async () => {
      await db.tracks.add({ ...t, id, token: id, label: t.label + " · Ghép câu" });
      await db.segments.bulkAdd(
        result.map((x, index) => ({
          ...x,
          index,
          id: buildSegmentId(id, index),
          trackId: id,
          vi: undefined,
          grammarData: undefined,
        })),
      );
    });
    router.push("/practice/" + t.videoId + "/" + encodeURIComponent(id));
  }
  return (
    <div className="lab">
      <select
        aria-label="Bài luyện"
        value={mode}
        onChange={(e) => {
          stop();
          change(e.target.value);
        }}
      >
        {["Shadowing", "Nghe chép chính tả", "Nghe điền từ", "Nhìn nghĩa và nói"].map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
      <div>
        <label>
          Lặp{" "}
          <select value={count} onChange={(e) => n(+e.target.value)}>
            {[1, 2, 3, 5, 10].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>{" "}
        <label>
          Nghỉ (giây){" "}
          <input
            type="number"
            min="0"
            max="60"
            step=".5"
            value={gap}
            onChange={(e) => g(Math.max(0, Math.min(60, +e.target.value)))}
          />
        </label>
        <button onClick={() => play(count, gap * 1000)}>▶ Lặp câu</button>
        <button onClick={stop}>Dừng</button>
      </div>
      <Line key={s.id + mode + s.text} {...{ s, mode, lang, patch, pick }} />
      <details>
        <summary>Từ đề xuất trong bài</summary>
        {suggestions.map(([w, v]) => (
          <button key={w} onClick={() => pick(w, v.i)}>
            {w} · {v.count}
          </button>
        ))}
        {!suggestions.length && "Không còn từ mới"}
      </details>
      <button
        disabled={!!progress}
        onClick={() =>
          void merge(true)
            .catch(() =>
              alert("Kiểm tra Ollama và LOCAL_GROUP_MODEL. Có thể dùng ghép nhanh bên dưới."),
            )
            .finally(() => P(""))
        }
      >
        {progress || "Ghép theo ngữ nghĩa · Ollama"}
      </button>
      <button onClick={() => void merge().catch(() => alert("Không lưu được bản ghép"))}>
        Ghép nhanh theo dấu câu và nhịp nghỉ
      </button>
    </div>
  );
}
function Line({
  s,
  mode,
  lang,
  patch,
  pick,
}: {
  s: S;
  mode: string;
  lang: string;
  patch: (s: S) => void;
  pick: (w: string, i: number) => void;
}) {
  const [a, set] = useState(""),
    [show, flip] = useState(false),
    [draft, d] = useState(s),
    [msg, m] = useState("");
  const missing = words(s.text, lang).sort((a, b) => b.length - a.length)[0] || s.text;
  async function save(x: S) {
    if (!x.text.trim() || x.startMs < 0 || x.endMs <= x.startMs)
      return m("Kiểm tra nội dung và mốc thời gian.");
    try {
      if (!(await db.segments.update(s.id, { ...x }))) throw Error();
      patch(x);
      d(x);
      m("Đã lưu");
    } catch {
      m("Không lưu được câu");
    }
  }
  return (
    <>
      {mode === "Nghe điền từ" && <p>{s.text.replaceAll(missing, " ____ ")}</p>}
      {mode === "Nhìn nghĩa và nói" ? (
        <p>{s.vi || "Dùng nút Dịch câu hoặc nhập nghĩa bên dưới, sau đó tự nói và đối chiếu."}</p>
      ) : (
        mode !== "Shadowing" && (
          <input
            placeholder="Nhập đáp án"
            value={a}
            onChange={(e) => {
              set(e.target.value);
              flip(false);
            }}
          />
        )
      )}
      {mode !== "Shadowing" && (
        <>
          <button onClick={() => flip(!show)}>Đối chiếu</button>
          {show && (
            <p>
              {mode !== "Nhìn nghĩa và nói" &&
                (score(a, mode === "Nghe điền từ" ? missing : s.text) ? "✓ " : "Thử lại · ")}
              {s.text}
            </p>
          )}
        </>
      )}
      <button
        onClick={async () => {
          try {
            const r = await (await fetch(lookupUrl(s.text, lang))).json();
            if (+r.responseStatus !== 200 || !r.responseData?.translatedText) throw Error();
            await save({ ...s, vi: r.responseData.translatedText });
          } catch {
            m("Không dịch được, hãy nhập nghĩa thủ công.");
          }
        }}
      >
        Dịch câu · MyMemory
      </button>
      <button onClick={() => pick(s.text, s.index)}>Đưa câu vào sổ từ</button>
      {mode === "Shadowing" && s.vi && <p>{s.vi}</p>}
      <details>
        <summary>Sửa phụ đề và thời gian</summary>
        <textarea value={draft.text} onChange={(e) => d({ ...draft, text: e.target.value })} />
        <textarea
          placeholder="Nghĩa tiếng Việt"
          value={draft.vi || ""}
          onChange={(e) => d({ ...draft, vi: e.target.value })}
        />
        {(["startMs", "endMs"] as const).map((p) => (
          <label key={p}>
            {p === "startMs" ? "Từ" : "Đến"} (giây){" "}
            <input
              type="number"
              min="0"
              step=".05"
              defaultValue={s[p] / 1000}
              onChange={(e) => d({ ...draft, [p]: Math.round(+e.target.value * 1000) })}
            />
          </label>
        ))}
        <button
          onClick={() =>
            void save({ ...draft, grammarData: draft.text === s.text ? s.grammarData : undefined })
          }
        >
          Lưu phụ đề
        </button>
      </details>
      <small role="status">{msg}</small>
      <Exercises
        text={s.text}
        raw={s.grammarData}
        save={(grammarData) => void save({ ...s, grammarData })}
      />
    </>
  );
}
