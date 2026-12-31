export function matchesLanguage(code: string, requested: string) {
  return (
    requested === "auto" ||
    code.toLowerCase().split("-")[0] === requested.toLowerCase().split("-")[0]
  );
}
export function lessonPrompt(url: string, lang: string) {
  return `Video học ngoại ngữ: ${url}. Ngôn ngữ cần nghe: ${lang}. Hãy nghe video hoặc tệp tôi gửi. Nếu không truy cập được âm thanh, hãy yêu cầu tôi gửi tệp, tuyệt đối không đoán lời hay thời gian. Nếu sai ngôn ngữ hãy báo lại. Xuất tệp SRT UTF-8 có thể tải xuống, mỗi câu nói một mục, đánh số từ 1, định dạng HH:MM:SS,mmm --> HH:MM:SS,mmm, dòng tiếp là nguyên văn, cách các mục một dòng trống. Bám sát thời điểm từng câu trong video gốc, không chồng lấn, không thêm bản dịch hoặc chú thích. Nếu là đoạn cắt, hỏi tôi mốc bắt đầu trong video gốc trước khi tính thời gian.`;
}
export function validCues(rows: { text: string; startMs: number; endMs: number }[]) {
  return (
    rows.length > 0 &&
    rows.every(
      (x) =>
        x.text.trim() &&
        Number.isFinite(x.startMs) &&
        Number.isFinite(x.endMs) &&
        x.startMs >= 0 &&
        x.endMs > x.startMs,
    )
  );
}
export function preferredTracks<T extends { languageCode: string }>(tracks: T[], lang: string) {
  const rank = (t: T) => (/^zh-(Hans|CN)/i.test(t.languageCode) ? 0 : 1);
  const list = tracks.filter((t) => matchesLanguage(t.languageCode, lang));
  return lang === "zh" ? list.sort((a, b) => rank(a) - rank(b)) : list;
}
export function readLessons(input: Record<string, [number, number, string][]>, ids: string[]) {
  return Object.fromEntries(
    ids.map((id) => {
      const cues = input[id].map(([startMs, endMs, text], index) => ({
        index,
        startMs,
        endMs,
        text,
      }));
      if (!validCues(cues)) throw Error("Dữ liệu câu không hợp lệ");
      return [id, cues] as const;
    }),
  );
}
