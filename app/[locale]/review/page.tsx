"use client";
import { useEffect, useState } from "react";
import { db } from "@/features/storage/db";
import { applyGrade, getDueEntries } from "@/features/vocabulary/study";
import { words, speak, score } from "@/lab/core";
import type { VocabularyRecord as V } from "@/types/models";
import { Link } from "@/i18n/navigation";
const modes = [
  "Nhìn từ đoán nghĩa",
  "Nhìn nghĩa nhớ từ",
  "Nghe chọn từ",
  "Nghe viết lại",
  "Điền từ trong câu",
  "Sắp xếp câu",
  "Shadowing câu",
];
export default function Review() {
  const [list, set] = useState<V[]>([]),
    [langs, L] = useState<Record<string, string>>({}),
    [mode, M] = useState(0),
    [now, tick] = useState(0);
  useEffect(() => {
    const refresh = () =>
      void Promise.all([db.vocabulary.toArray(), db.tracks.toArray()]).then(([v, t]) => {
        const lang = localStorage.getItem("lhl-lang") || "en";
        const ids = new Set(
          t.filter((x) => x.languageCode.toLowerCase().split("-")[0] === lang).map((x) => x.id),
        );
        set(lang === "all" ? v : v.filter((x) => ids.has(x.trackId)));
        L(Object.fromEntries(t.map((x) => [x.id, x.languageCode])));
        tick(Date.now());
      });
    refresh();
    window.addEventListener("lhl-sync-complete", refresh);
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("lhl-sync-complete", refresh);
    };
  }, []);
  const due = getDueEntries(list, now),
    q = due.filter((v) =>
      mode < 2
        ? !!v.meaning
        : mode === 4
          ? !!v.segmentText?.toLowerCase().includes(v.word.toLowerCase())
          : mode === 5
            ? words(v.segmentText || v.word, langs[v.trackId] || "en").length > 1
            : true,
    );
  return (
    <section className="card lab">
      <h2>Ôn tập chung</h2>
      <p>
        {due.length} đến hạn · {list.length} thẻ trong tất cả bài học
      </p>
      <select value={mode} onChange={(e) => M(+e.target.value)}>
        {modes.map((m, i) => (
          <option key={m} value={i}>
            {m}
          </option>
        ))}
      </select>
      {q[0] ? (
        <Card
          key={q[0].id + mode}
          v={q[0]}
          mode={mode}
          lang={langs[q[0].trackId] || "en"}
          pool={list.filter((x) => langs[x.trackId] === langs[q[0].trackId])}
          update={(v) => set(list.map((x) => (x.id === v.id ? v : x)))}
        />
      ) : (
        <p>
          {now
            ? "Không có thẻ phù hợp đến hạn. Thử chế độ khác hoặc thêm thẻ trong bài học."
            : "Đang tải…"}
        </p>
      )}
      <details>
        <summary>Sổ từ và câu</summary>
        {list.map((v) => (
          <p key={v.id}>
            <Link href={"/practice/" + v.videoId + "/" + encodeURIComponent(v.trackId)}>
              {v.word} · {v.meaning || "Bổ sung nghĩa"} — {v.videoTitle}
            </Link>
          </p>
        ))}
      </details>
    </section>
  );
}
function shuffle(a: string[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function Card({
  v,
  lang,
  mode,
  pool,
  update,
}: {
  v: V;
  lang: string;
  mode: number;
  pool: V[];
  update: (x: V) => void;
}) {
  const [a, set] = useState(""),
    [show, F] = useState(false),
    [busy, B] = useState(false),
    [used, U] = useState<number[]>([]);
  const line = v.segmentText || v.word,
    answer = mode === 0 ? v.meaning! : mode >= 5 ? line : v.word;
  const [options] = useState(() =>
    mode === 5
      ? shuffle(words(line, lang))
      : shuffle([
          v.word,
          ...Array.from(new Set(pool.map((x) => x.word)))
            .filter((w) => w !== v.word)
            .slice(0, 3),
        ]),
  );
  return (
    <div className="lab">
      <small>{v.videoTitle}</small>
      <h2>
        {
          [
            v.word,
            v.meaning,
            "Nghe và chọn",
            "Nghe và viết",
            line.replace(
              new RegExp(v.word.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, "\\$&"), "giu"),
              " ____ ",
            ),
            "Ghép các từ",
            line,
          ][mode]
        }
      </h2>
      {[2, 3, 6].includes(mode) && (
        <button onClick={() => speak(mode === 6 ? line : v.word, lang)}>▶ Nghe mẫu</button>
      )}
      {mode === 5 ? (
        <>
          <p>{used.map((i) => options[i]).join(" ")}</p>
          <div>
            {options.map((w, i) => (
              <button
                disabled={used.includes(i)}
                key={i}
                onClick={() => {
                  U([...used, i]);
                  set(a + w);
                }}
              >
                {w}
              </button>
            ))}
            <button
              onClick={() => {
                U([]);
                set("");
              }}
            >
              Làm lại
            </button>
          </div>
        </>
      ) : mode === 2 && options.length > 1 ? (
        <div>
          {options.map((w) => (
            <button
              key={w}
              onClick={() => {
                set(w);
                F(true);
              }}
            >
              {w}
            </button>
          ))}
        </div>
      ) : (
        mode !== 6 && (
          <input
            placeholder="Nhập đáp án hoặc tự nhẩm"
            value={a}
            onChange={(e) => set(e.target.value)}
          />
        )
      )}
      {!show ? (
        <button onClick={() => F(true)}>Xem đáp án</button>
      ) : (
        <>
          <strong>
            {a && (score(a, answer) ? "✓ " : "Đối chiếu · ")}
            {v.word} — {v.meaning}
          </strong>
          <p>{line}</p>
          <Link
            href={
              "/practice/" +
              v.videoId +
              "/" +
              encodeURIComponent(v.trackId) +
              "?sentence=" +
              (v.segmentIndex ?? 0)
            }
          >
            Mở câu gốc để thu âm
          </Link>
          <div>
            {(["again", "good", "easy"] as const).map((g, i) => (
              <button
                disabled={busy}
                key={g}
                onClick={async () => {
                  B(true);
                  try {
                    const review = applyGrade(v, g, Date.now()).review;
                    if (!(await db.vocabulary.update(v.id, { review }))) throw Error();
                    update({ ...v, review });
                  } catch {
                    alert("Không lưu được lịch ôn");
                  } finally {
                    B(false);
                  }
                }}
              >
                {["Quên", "Nhớ", "Dễ"][i]}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
