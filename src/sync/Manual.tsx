import { useState, useRef, useEffect } from "react";
import Peer, { type DataConnection } from "peerjs";
import { tables } from "./core";
import { db } from "../features/storage/db";
type Pack = Record<string, Record<string, unknown>[]>;
async function snapshot() {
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
  await db.transaction(
    "rw",
    tables.map((t) => db.table(t)),
    async () => {
      for (const t of tables) {
        const rows = data[t],
          id = t === "courses" ? "key" : t === "progress" ? "trackId" : "id";
        if (!Array.isArray(rows) || rows.some((r) => !r || typeof r[id] !== "string"))
          throw Error();
        await db.table(t).bulkPut(rows);
      }
    },
  );
}
export function SyncControl() {
  const [open, O] = useState(false),
    [pin, C] = useState(""),
    [code, P] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  const cancel = useRef(() => {});
  useEffect(() => () => cancel.current(), []);
  function start(send: boolean) {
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
    function finish(s: string) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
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
            Giữ hai máy mở. Máy nhận giữ bài riêng, dữ liệu trùng sẽ lấy theo máy gửi. Không chuyển
            bản ghi âm.
          </p>
          {code && (
            <div className="sync-code">
              <strong>{code}</strong>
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
            Chỉ chia sẻ mã với máy của bạn. Ai có mã khi máy gửi đang chờ đều có thể nhận dữ liệu.
          </small>
        </section>
      )}
    </div>
  );
  function PInput(s: string) {
    C(s.toUpperCase().replace(/[^A-Z0-9]/g, ""));
  }
}
