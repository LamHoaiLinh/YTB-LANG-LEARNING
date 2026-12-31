import { useState, useRef, useEffect } from "react";
import Peer, { type DataConnection } from "peerjs";
import { tables } from "./core";
import { parsePack, type Pack } from "./pack";
import { apiUrl, hasPublicBackend } from "../lib/backend";
import { migrateCourses } from "./client";
import { db } from "../features/storage/db";

async function snapshot() {
  await migrateCourses();
  return db.transaction(
    "r",
    tables.map((t) => db.table(t)),
    async () =>
      Object.fromEntries(
        await Promise.all(tables.map(async (t) => [t, await db.table(t).toArray()])),
      ),
  );
}
async function save(data: Pack) {
  const pack = parsePack(data);
  await db.transaction(
    "rw",
    tables.map((t) => db.table(t)),
    async () => {
      for (const table of tables) await db.table(table).bulkPut(pack[table]);
    },
  );
}
async function sendRequest(action: "send" | "receive", body: unknown, signal: AbortSignal) {
  const r = await fetch(apiUrl("/api/transfer/" + action), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
    cache: "no-store",
  });
  const value = await r.json();
  if (!r.ok) throw Error(value.error || "Không kết nối được máy chủ.");
  return value;
}
export function SyncControl() {
  const [open, O] = useState(false),
    [pin, C] = useState(""),
    [code, P] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  const cancel = useRef(() => {});
  const relayEnabled = hasPublicBackend();
  const [expires, setExpires] = useState(0);
  async function relayStart(send: boolean) {
    cancel.current();
    const controller = new AbortController();
    cancel.current = () => controller.abort();
    B(true);
    M(send ? "Đang gửi bản sao lên máy chủ…" : "Đang nhận dữ liệu…");
    P("");
    const timeout = setTimeout(() => controller.abort(), 60000);
    try {
      const payload = send ? { v: 1, pack: await snapshot() } : { code: pin };
      const result = await sendRequest(send ? "send" : "receive", payload, controller.signal);
      if (controller.signal.aborted) return;
      if (send) {
        P(result.code);
        setExpires(result.expires);
        M("Mã đã sẵn sàng. Có thể đóng máy gửi.");
      } else {
        if (result.v !== 1) throw Error("Dữ liệu không hợp lệ.");
        await save(result.pack);
        M("Đã nhận và lưu dữ liệu.");
        C("");
        window.dispatchEvent(new Event("lhl-sync-complete"));
      }
    } catch (e) {
      M(
        controller.signal.aborted
          ? "Đã dừng hoặc hết thời gian."
          : e instanceof Error
            ? e.message
            : "Không đồng bộ được.",
      );
    } finally {
      clearTimeout(timeout);
      B(false);
    }
  }
  async function exportBackup() {
    try {
      const pack = await snapshot();
      const blob = new Blob([JSON.stringify({ v: 1, pack })], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "LHL-YTB-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      M("Đã tạo tệp sao lưu.");
    } catch {
      M("Không xuất được tệp.");
    }
  }
  async function importBackup(file: File) {
    B(true);
    try {
      const input = JSON.parse(await file.text());
      if (input.v !== 1) throw Error();
      await save(input.pack);
      M("Đã nhập dữ liệu.");
      window.dispatchEvent(new Event("lhl-sync-complete"));
    } catch {
      M("Tệp sao lưu không hợp lệ.");
    } finally {
      B(false);
    }
  }
  useEffect(() => () => cancel.current(), []);
  function start(send: boolean) {
    if (relayEnabled) {
      void relayStart(send);
      return;
    }
    cancel.current();
    B(true);
    M("Đang kết nối…");
    const key = send
      ? Array.from(
          crypto.getRandomValues(new Uint8Array(6)),
          (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v & 31],
        ).join("")
      : pin;
    const id = "lhl-ytb-v1-" + key;
    const peer = send ? new Peer(id) : new Peer();
    let done = false,
      locked = false;
    const timeout = setTimeout(() => finish("Hết thời gian. Hãy tạo mã mới."), 300000);
    let connectionTimer: ReturnType<typeof setTimeout> | undefined;
    if (!send)
      connectionTimer = setTimeout(
        () => finish("Không kết nối được hai máy. Hãy dùng tệp sao lưu."),
        25000,
      );
    function finish(s: string) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      clearTimeout(connectionTimer);
      peer.destroy();
      P("");
      B(false);
      M(s);
    }
    cancel.current = () => finish("Đã dừng.");
    const fail = () => finish("Không kết nối được. Kiểm tra mã, mạng và giữ cả hai máy mở.");
    peer.on("error", fail);
    peer.on("open", () => {
      if (send) {
        P(key);
        M("Chờ máy nhận · Mã dùng một lần trong 5 phút");
      } else bind(peer.connect(id, { reliable: true }));
    });
    peer.on("connection", (c) => {
      if (send && !locked) {
        locked = true;
        bind(c);
      } else c.close();
    });
    function bind(c: DataConnection) {
      c.on("error", fail);
      c.on("close", () => {
        if (!done) fail();
      });
      c.on("open", async () => {
        clearTimeout(connectionTimer);
        try {
          if (send) {
            M("Đang gửi…");
            const pack = await snapshot();
            if (!done) await c.send({ v: 1, pack });
          } else M("Đang nhận…");
        } catch {
          fail();
        }
      });
      let received = false;
      c.on("data", async (raw) => {
        if (done || received) return;
        received = true;
        try {
          const packet = raw as { v: number; pack: Pack; ok: boolean };
          if (send) {
            if (packet.ok) finish("Máy nhận đã lưu dữ liệu.");
            else fail();
            return;
          }
          if (packet.v !== 1 || !packet.pack) throw Error();
          await save(packet.pack);
          await c.send({ ok: true });
          M("Đã lưu. Đang mở thư viện…");
          clearTimeout(timeout);
          done = true;
          setTimeout(() => {
            peer.destroy();
            location.assign("./");
          }, 1000);
        } catch {
          finish("Không nhận được dữ liệu hợp lệ. Hãy thử lại.");
        }
      });
    }
  }
  return (
    <div className="sync-widget">
      <div className="sync-bar">
        <button
          className="btn secondary"
          onClick={() => {
            if (open) cancel.current();
            O(!open);
          }}
        >
          ⇄ Đồng bộ
        </button>
        <span role="status">{msg}</span>
      </div>
      {open && (
        <section className="card sync-panel">
          <h3>Chuyển dữ liệu một lần</h3>
          <p>
            {relayEnabled
              ? "Mã có hiệu lực 15 phút; máy gửi có thể đóng sau khi tạo mã."
              : "Giữ hai máy mở. Kết nối trực tiếp có thể bị mạng chặn."}{" "}
            Máy nhận giữ bài riêng, dữ liệu trùng sẽ lấy theo máy gửi. Không chuyển bản ghi âm.
          </p>
          {code && (
            <div className="sync-code">
              <strong>{code}</strong>
              <button
                type="button"
                className="btn secondary"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(code)
                    .then(() => M("Đã sao chép mã."))
                    .catch(() => M("Hãy sao chép mã bằng tay."))
                }
              >
                Sao chép
              </button>
              {relayEnabled && expires > 0 && (
                <small>Hết hạn lúc {new Date(expires).toLocaleTimeString("vi-VN")}</small>
              )}
            </div>
          )}
          {busy ? (
            <button className="btn secondary" onClick={() => cancel.current()}>
              Hủy
            </button>
          ) : (
            <div className="sync-actions">
              <button className="btn primary" onClick={() => start(true)}>
                Gửi · Tạo mã
              </button>
              <input
                placeholder="Mã 6 ký tự"
                aria-label="Mã 6 ký tự"
                maxLength={6}
                autoCapitalize="characters"
                value={pin}
                onChange={(e) => PInput(e.target.value)}
              />
              <button
                className="btn secondary"
                disabled={pin.length !== 6}
                onClick={() => start(false)}
              >
                Nhận
              </button>
            </div>
          )}
          <small>
            Chỉ chia sẻ mã với máy của bạn. Bất kỳ ai biết mã còn hiệu lực đều có thể nhận dữ liệu.
          </small>
          <details>
            <summary>Sao lưu bằng tệp JSON</summary>
            <div className="sync-actions">
              <button className="btn secondary" disabled={busy} onClick={() => void exportBackup()}>
                Xuất bản sao
              </button>
              <label>
                Nhập bản sao
                <input
                  disabled={busy}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void importBackup(file);
                    e.currentTarget.value = "";
                  }}
                />
              </label>
            </div>
          </details>
        </section>
      )}
    </div>
  );
  function PInput(s: string) {
    C(s.toUpperCase().replace(/[^A-Z0-9]/g, ""));
  }
}
