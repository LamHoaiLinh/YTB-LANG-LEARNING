import { Prepare } from "./Prepare";
import React, { useState } from "react";
import { catalog } from "./catalog";
import { page } from "./navigation";
import { HistoryClient } from "../src/features/history/HistoryClient";
export const names: Record<string, string> = {
  en: "🇬🇧 Tiếng Anh",
  zh: "🇨🇳 Tiếng Trung",
  es: "🇪🇸 Tây Ban Nha",
  all: "🌐 Tất cả",
};
export const lang = localStorage.getItem("lhl-lang") || "en";
const levels = ["Tất cả", "Dễ", "Trung bình", "Khá khó"];
export function Library() {
  const key = "lhl-list-" + lang;
  const mine = lang === "all" || location.search.includes("mine=1"),
    [q, Q] = useState(""),
    [level, L] = useState(0),
    [selected, S] = useState(-1),
    [guess, G] = useState(""),
    [result, R] = useState("");
  const [changes, C] = useState<Record<number, string>>(() =>
    JSON.parse(localStorage.getItem(key) || "{}"),
  );
  function change(i: number, v: string) {
    const next = { ...changes, [i]: v };
    C(next);
    localStorage.setItem(key, JSON.stringify(next));
    S(-1);
  }
  const rows = (catalog[lang as keyof typeof catalog] || [])
    .map((r, i) => ({ ...r, i, title: changes[i] ?? r.title, n: i < 7 ? 1 : i < 14 ? 2 : 3 }))
    .filter(
      (r) =>
        r.title &&
        (!level || level === r.n) &&
        r.title.toLowerCase().includes(q.trim().toLowerCase()),
    );
  const item = rows.find((r) => r.i === selected);
  const watch = (id: string) => "https://www.youtube.com/watch?v=" + id;
  return (
    <div className="shelf">
      {new URLSearchParams(location.search).get("ready") === "60" && (
        <p role="status">Đã có 60 bài trên máy. Chọn ngôn ngữ rồi nhấn vào ảnh để học.</p>
      )}
      <div className="shelfTop">
        <h1>Thư viện học</h1>
        <a href={page("/import")}>＋ Thêm video</a>
      </div>
      <div className="tabs">
        {lang !== "all" && (
          <button className={!mine ? "on" : ""} onClick={() => location.assign(page("/dashboard"))}>
            Khám phá
          </button>
        )}
        <button
          className={mine ? "on" : ""}
          onClick={() => location.assign(page("/dashboard?mine=1"))}
        >
          Bài của tôi
        </button>
      </div>
      {mine ? (
        <HistoryClient />
      ) : (
        <>
          <Prepare />
          <div className="tools">
            <input
              type="search"
              placeholder="Tìm bài học…"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
            <div>
              {levels.map((x, i) => (
                <button key={i} className={level === i ? "on" : ""} onClick={() => L(i)}>
                  {x}
                </button>
              ))}
            </div>
          </div>
          <div className="tiles">
            {rows.map(({ id, title, i, n }) => (
              <article key={id}>
                <a href={page("/import?lesson=" + id)}>
                  <div className="cover">
                    <img
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                      loading={i < 4 ? "eager" : "lazy"}
                      src={"https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"}
                      alt=""
                    />
                    <b>▶</b>
                  </div>
                  <small className={"lv" + n}>{levels[n]}</small>
                  <span>Bài {i + 1}</span>
                  <h3>{title}</h3>
                </a>
                <button
                  aria-label={"Bài tập và tùy chọn " + title}
                  onClick={() => {
                    S(i);
                    G("");
                    R("");
                  }}
                >
                  Bài tập　· · ·
                </button>
              </article>
            ))}
          </div>
          {!rows.length && <p>Không có bài phù hợp.</p>}
          {Object.keys(changes).length > 0 && (
            <button
              onClick={() => {
                if (confirm("Khôi phục tên và các bài đã ẩn trong danh sách gợi ý?")) {
                  localStorage.removeItem(key);
                  C({});
                }
              }}
            >
              Khôi phục danh sách gốc
            </button>
          )}
          {item && (
            <div className="shade" onClick={() => S(-1)}>
              <section
                role="dialog"
                aria-label="Bài tập nhanh"
                onClick={(e) => e.stopPropagation()}
              >
                <button style={{ float: "right" }} onClick={() => S(-1)}>
                  Đóng ×
                </button>
                <h3>{item.title}</h3>
                <p>Điền phần còn thiếu</p>
                <strong>{item.phrase.split(" ").slice(0, -1).join(" ")} ____</strong>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const a = item.phrase.split(" ").pop()!;
                    R(
                      guess.trim().toLowerCase() === a.toLowerCase()
                        ? "Chính xác!"
                        : "Đáp án đúng là " + a,
                    );
                  }}
                >
                  <input
                    required
                    placeholder="Câu trả lời"
                    value={guess}
                    onChange={(e) => G(e.target.value)}
                  />
                  <button>Kiểm tra</button>
                </form>
                <p aria-live="polite">{result}</p>
                <a href={watch(item.id)} target="_blank" rel="noreferrer">
                  Xem trên YouTube ↗
                </a>
                <hr />
                <button
                  onClick={() => {
                    const v = prompt("Tên bài", item.title)?.trim();
                    if (v) change(item.i, v);
                  }}
                >
                  Đổi tên
                </button>
                <button
                  onClick={() => {
                    if (confirm("Ẩn bài gợi ý này? Bài đã lưu vẫn được giữ.")) change(item.i, "");
                  }}
                >
                  Ẩn bài
                </button>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
