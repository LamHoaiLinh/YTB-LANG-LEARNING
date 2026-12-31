import { Unlock } from "./Unlock";
import { loadBackend, hasPublicBackend } from "../src/lib/backend";
import { page } from "./navigation";
import React from "react";
import { createRoot } from "react-dom/client";
import { IntlProvider } from "use-intl";
import messages from "./vi.json";
import { HistoryClient } from "../src/features/history/HistoryClient";
import { ImportClient } from "../src/features/import/ImportClient";
import { PracticeClient } from "../src/features/practice/PracticeClient";
import Review from "../app/[locale]/review/page";
import { SyncControl } from "../src/sync/Manual";
import "../app/globals.css";
import { Library, lang, names } from "./Library";
import "./fresh.css";
function App() {
  React.useEffect(() => {
    const nav = document.querySelector(".lhl-header nav");
    let timer = 0;
    function wake() {
      nav?.classList.add("awake");
      clearTimeout(timer);
      timer = window.setTimeout(() => nav?.classList.remove("awake"), 2200);
    }
    wake();
    for (const event of ["scroll", "wheel", "touchmove"])
      window.addEventListener(event, wake, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      for (const event of ["scroll", "wheel", "touchmove"])
        window.removeEventListener(event, wake, true);
    };
  }, []);

  const path = (
    location.pathname.startsWith("/YTB-LANG-LEARNING/")
      ? new URLSearchParams(location.search).get("page") || "/"
      : location.pathname
  )
    .split("/")
    .filter(Boolean);
  if (["en", "zh-Hans", "zh-Hant", "ja", "ru", "vi"].includes(path[0])) path.shift();
  const route = path[0] || "dashboard";
  return (
    <IntlProvider locale="en" messages={messages} timeZone="Asia/Ho_Chi_Minh">
      <div className="app-bg">
        <header className="lhl-header">
          <a className="lhl-brand" href={page("/")}>
            <b>▶</b> LHL <span>Learning</span>
          </a>
          <select
            aria-label="Ngôn ngữ học"
            value={lang}
            onChange={(e) => {
              localStorage.setItem("lhl-lang", e.target.value);
              location.href = page("/");
            }}
          >
            {Object.entries(names).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <SyncControl />
          <nav aria-label="Điều hướng">
            {(
              [
                ["/dashboard", "Thư viện"],
                ["/dashboard?mine=1", "Đã lưu"],
                ["/review", "Ôn tập SRS"],
                ["/guide", "Hướng dẫn"],
              ] as const
            ).map(([url, label]) => (
              <a
                className={
                  (location.search.includes("mine=1") ? url.includes("mine") : url === "/" + route)
                    ? "active"
                    : ""
                }
                key={url}
                href={page(url)}
              >
                <i>
                  {url.includes("mine")
                    ? "▤"
                    : url.includes("review")
                      ? "↻"
                      : url.includes("guide")
                        ? "ⓘ"
                        : "▦"}
                </i>
                {label}
              </a>
            ))}
          </nav>
        </header>

        <main className="page-wrap" id="main-content">
          {route === "practice" && path[1] && path[2] ? (
            <PracticeClient
              videoId={decodeURIComponent(path[1])}
              trackId={decodeURIComponent(path[2])}
            />
          ) : route === "import" ? (
            <ImportClient />
          ) : route === "review" ? (
            <Review />
          ) : route === "guide" ? (
            <section className="card lab">
              <h2>Hướng dẫn học</h2>
              <ol>
                <li>
                  Dán link YouTube tại Thêm video.{" "}
                  {hasPublicBackend()
                    ? "Ứng dụng sẽ tìm phụ đề có sẵn."
                    : "Có thể dùng tiện ích Chrome hoặc nhập tệp phụ đề trong lúc chưa kết nối máy chủ."}
                </li>
                <li>Chọn câu và tốc độ, chỉnh vòng lặp, khoảng nghỉ và mốc thời gian.</li>
                <li>Tra nghĩa, lưu từ hoặc cụm từ, luyện nghe và làm bài tập.</li>
                <li>Ôn tập chung theo lịch SRS.</li>
                <li>Chọn Đồng bộ, tạo mã rồi nhập mã ở máy nhận và nhấn Nhận.</li>
              </ol>
              <p>
                Máy chủ web không chạy Whisper hoặc Ollama cục bộ. Có thể tạo phụ đề trên máy cá
                nhân rồi nhập vào đây. Playlist cần cấu hình YouTube Data API. YouTube có thể hạn
                chế việc tải CC từ máy chủ; nếu gặp vấn đề, hãy nhập phụ đề trực tiếp.
              </p>
              <p>
                Để thêm ứng dụng trên iPhone: mở link bằng Safari, chọn Chia sẻ → Thêm vào MH chính.
              </p>
            </section>
          ) : (
            <Library />
          )}
        </main>
      </div>
    </IntlProvider>
  );
}
void loadBackend().finally(() =>
  createRoot(document.getElementById("root")!).render(
    location.hash.startsWith("#lessons=") ? <Unlock /> : <App />,
  ),
);
