"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, readGroup, synchronize, writeGroup } from "./client";
type Pair = { group: string; code: string; expires: number };
export function SyncControl() {
  const [group, G] = useState(""),
    [open, O] = useState(false),
    [pair, P] = useState<Pair | null>(null),
    [code, C] = useState(""),
    [status, S] = useState("Chưa kết nối"),
    [busy, B] = useState(false),
    [last, L] = useState(0),
    [now, N] = useState(0);
  const locking = useRef(false);
  useEffect(() => {
    G(readGroup());
    N(Date.now());
    const id = setInterval(() => N(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const sync = useCallback(async (g: string) => {
    if (!g || locking.current || !navigator.onLine) return;
    locking.current = true;
    B(true);
    S("Đang đồng bộ…");
    try {
      const updates = await synchronize(g);
      L(Date.now());
      S("Đã đồng bộ");
      if (updates) window.dispatchEvent(new Event("lhl-sync-complete"));
    } catch (e) {
      S(e instanceof Error ? e.message : "Lỗi đồng bộ");
    } finally {
      locking.current = false;
      B(false);
    }
  }, []);
  useEffect(() => {
    if (!group) return;
    void sync(group);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void sync(group);
    }, 20000);
    const handle = () => {
      if (document.visibilityState === "visible") void sync(group);
    };
    window.addEventListener("online", handle);
    window.addEventListener("focus", handle);
    document.addEventListener("visibilitychange", handle);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", handle);
      window.removeEventListener("focus", handle);
      document.removeEventListener("visibilitychange", handle);
    };
  }, [group, sync]);
  async function pairDevice(join: boolean) {
    if (locking.current) return;
    locking.current = true;
    B(true);
    try {
      if (join) {
        const r = await api<{ group: string }>("join", { code });
        writeGroup(r.group);
        G(r.group);
        C("");
        P(null);
        S("Đã kết nối");
      } else {
        const r = await api<Pair>(group ? "code" : "create", group ? { group } : {});
        writeGroup(r.group);
        G(r.group);
        P(r);
        S("Mã sẵn sàng");
      }
    } catch (e) {
      S(e instanceof Error ? e.message : "Không kết nối được");
    } finally {
      locking.current = false;
      B(false);
      if (group) void sync(group);
    }
  }
  const live = pair && pair.expires > now;
  return (
    <div className="sync-widget">
      <div className="sync-bar">
        <button
          type="button"
          className="btn secondary"
          onClick={() => O(!open)}
          aria-expanded={open}
        >
          ⇄ Đồng bộ {group ? "✓" : ""}
        </button>
        <span role="status" className="sync-status">
          {group
            ? busy
              ? "Đang đồng bộ…"
              : last && status === "Đã đồng bộ"
                ? "Đã đồng bộ lúc " +
                  new Date(last).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
                : status
            : "Ghép máy bằng mã 6 ký tự"}
        </span>
      </div>
      {open && (
        <section className="card sync-panel">
          <h3>Đồng bộ thiết bị</h3>
          <p>
            Mở ứng dụng trên máy còn lại bằng cùng tài khoản ChatGPT, nhập mã 6 ký tự để kết nối.
          </p>
          {live && (
            <div className="sync-code">
              <strong>{pair.code}</strong>
              <button
                type="button"
                className="btn secondary"
                onClick={() =>
                  navigator.clipboard
                    ?.writeText(pair.code)
                    .then(() => S("Đã sao chép mã"))
                    .catch(() => S("Bạn có thể chép mã thủ công"))
                }
              >
                Sao chép
              </button>
              <small>
                Mã dùng một lần · Còn {Math.max(0, Math.ceil((pair.expires - now) / 60000))} phút
              </small>
            </div>
          )}
          <div className="sync-actions">
            <button className="btn primary" disabled={busy} onClick={() => void pairDevice(false)}>
              {group ? "Mã cho máy khác" : "Tạo mã"}
            </button>
            {group && (
              <button className="btn secondary" disabled={busy} onClick={() => void sync(group)}>
                Đồng bộ ngay
              </button>
            )}
          </div>
          {!group && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void pairDevice(true);
              }}
              className="sync-actions"
            >
              <input
                aria-label="Mã kết nối"
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={6}
                placeholder="MÃ 6 KÝ TỰ"
                value={code}
                onChange={(e) => C(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              />
              <button className="btn secondary" disabled={busy || code.length !== 6}>
                Kết nối
              </button>
            </form>
          )}
          <p role="status" className="muted">
            {status}
          </p>
          <small>
            Đồng bộ bài học, phụ đề, từ/câu, ngữ pháp, lịch SRS, tiến độ và playlist. Bản thu âm ở
            lại trên từng thiết bị.
          </small>
          {group && (
            <button
              className="text-btn"
              disabled={busy}
              onClick={() => {
                if (confirm("Ngắt thiết bị này? Dữ liệu vẫn được giữ.")) {
                  writeGroup("");
                  G("");
                  P(null);
                  L(0);
                  S("Chưa kết nối");
                }
              }}
            >
              Ngắt thiết bị
            </button>
          )}
        </section>
      )}
    </div>
  );
}
