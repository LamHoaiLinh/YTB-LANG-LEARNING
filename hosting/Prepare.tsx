import React, { useState, useRef } from "react";
import { catalog } from "./catalog";
import { db } from "../src/features/storage/db";
import { matchesLanguage, validCues, preferredTracks } from "../src/lab/lesson";
import { mapTracks, mapSegments, saveImportBundle } from "../src/features/storage/repository";
import { fetchTranscriptTracks, fetchTranscriptSegments } from "../src/lib/apiClient";

async function prepare(id: string, title: string, lang: string) {
  const tracks = await db.tracks.where("videoId").equals(id).toArray();
  for (const t of tracks)
    if (
      matchesLanguage(t.languageCode, lang) &&
      (await db.segments.where("trackId").equals(t.id).first())
    )
      return false;
  const meta = await fetchTranscriptTracks({
    url: "https://www.youtube.com/watch?v=" + id,
    preferredLanguage: lang,
  });
  if (meta.videoId !== id) throw Error();
  const track = preferredTracks(meta.tracks, lang)[0];
  if (!track) throw Error();
  const data = await fetchTranscriptSegments({ videoId: id, trackToken: track.token });
  if (
    data.videoId !== id ||
    !matchesLanguage(data.track.languageCode, lang) ||
    !validCues(data.segments)
  )
    throw Error();
  const now = Date.now(),
    mapped = mapTracks(id, [data.track], now),
    targetTrackId = mapped[0].id;
  await saveImportBundle({
    video: { id, youtubeVideoId: id, title, createdAt: now },
    tracks: mapped,
    targetTrackId,
    segments: mapSegments(targetTrackId, data.segments),
  });
  return true;
}
export function Prepare() {
  const [busy, setBusy] = useState(false),
    [msg, M] = useState(""),
    stop = useRef(false);
  React.useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  async function run() {
    if (busy) {
      stop.current = true;
      M("Đang dừng…");
      return;
    }
    stop.current = false;
    setBusy(true);
    let done = 0;
    const failed: string[] = [];
    outer: for (const [lang, rows] of Object.entries(catalog)) {
      for (const [i, r] of rows.entries()) {
        if (stop.current) break outer;
        const start = Date.now();
        M("Đang kiểm tra " + lang.toUpperCase() + " " + (i + 1) + " · Đã có " + done + "/60");
        try {
          const loaded = await prepare(r.id, r.title, lang);
          done++;
          if (!loaded) continue;
        } catch {
          failed.push(lang.toUpperCase() + (i + 1));
        }
        if (Date.now() - start > 0 && !stop.current)
          await new Promise((r) => setTimeout(r, Math.max(0, 2150 - Date.now() + start)));
      }
    }
    M(
      (stop.current ? "Đã dừng. " : "") +
        "Có " +
        done +
        "/60 bài trong lần kiểm tra này." +
        (failed.length ? " Bấm tải lại để bổ sung " + failed.join(", ") : ""),
    );
    setBusy(false);
  }
  return (
    <details className="prepare">
      <summary>Tải trước phụ đề · 60 bài</summary>
      <p>
        Giữ trang này mở vài phút. Bài có sẵn sẽ được giữ nguyên. Khi chuyển máy, dùng Đồng bộ để
        gửi cả phụ đề. Video vẫn cần Internet.
      </p>
      <button onClick={run}>{busy ? "Dừng" : "Tải vào Đã lưu"}</button>{" "}
      <small role="status">{msg}</small>
    </details>
  );
}
