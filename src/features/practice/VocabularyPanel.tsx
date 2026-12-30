"use client";

import { memo, useEffect, useState, useRef } from "react";
import { useTranslations } from "next-intl";
import type { VocabularyRecord } from "@/types/models";

import { applyGrade, getDueEntries, lookupUrl } from "../vocabulary/study";
import { db } from "../storage/db";
import { cleanVocabularyText } from "../vocabulary/words";
type VocabularyPanelProps = {
  items: VocabularyRecord[];
  wordDraft: string;
  onWordDraftChange: (value: string) => void;
  language: string;
  onSave: (meaning: string) => void;
  onDelete: (id: string) => void;
  feedback?: string;
  canSave: boolean;
};

export const VocabularyPanel = memo(function VocabularyPanel({
  language,
  items,
  wordDraft,
  onWordDraftChange,
  onSave,
  onDelete,
  feedback,
  canSave,
}: VocabularyPanelProps): JSX.Element {
  const t = useTranslations("PracticeClient");

  const [reviewing, start] = useState(false);
  const [now, tick] = useState(() => Date.now());
  const [shown, reveal] = useState(false);
  const [grades, setGrades] = useState<Record<string, VocabularyRecord["review"]>>({});
  const [error, fail] = useState("");
  const [busy, lock] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const due = getDueEntries(
    items.map((i) => ({ ...i, review: grades[i.id + "-" + i.createdAt] ?? i.review })),
    now,
  );
  const card = due[0];
  async function grade(g: "again" | "good" | "easy") {
    if (!card || busy) return;
    lock(true);
    try {
      const review = applyGrade(card, g, Date.now()).review;
      if (!(await db.vocabulary.update(card.id, { review }))) throw Error();
      setGrades((prev) => ({ ...prev, [card.id + "-" + card.createdAt]: review }));
      reveal(false);
      fail("");
      tick(Date.now());
    } catch {
      fail("Không lưu được lịch ôn. Hãy thử lại.");
    } finally {
      lock(false);
    }
  }
  return (
    <section className="vocabulary-panel">
      <div className="vocabulary-panel-header">
        <div>
          <h3 className="segment-title">{t("vocabularyTitle")}</h3>
          <p className="muted vocabulary-subtitle">{t("vocabularyHint")}</p>
        </div>
        <span className="progress-pct">{t("vocabularyCount", { count: items.length })}</span>
      </div>

      <div className="vocabulary-input-row">
        <input
          type="text"
          value={wordDraft}
          onChange={(event) => onWordDraftChange(event.target.value)}
          placeholder={t("vocabularyPlaceholder")}
          aria-label={t("vocabularyInputLabel")}
        />
      </div>
      <Lookup
        key={wordDraft}
        language={language}
        word={cleanVocabularyText(wordDraft)}
        save={onSave}
        enabled={canSave}
        initial={
          items.find(
            (i) =>
              i.normalizedWord ===
              cleanVocabularyText(wordDraft).normalize("NFKC").toLocaleLowerCase(),
          )?.meaning
        }
      />
      <button
        className="btn secondary"
        type="button"
        onClick={() => {
          start(!reviewing);
          reveal(false);
          tick(Date.now());
        }}
      >
        {reviewing ? "Quay lại sổ từ" : "Ôn SRS · " + due.length + " từ đến hạn"}
      </button>
      {reviewing && (
        <div className="study-card" aria-live="polite">
          {card ? (
            <>
              <small>{due.length} từ còn lại trong bài</small>
              <h3>{card.word}</h3>
              <p>{card.segmentText}</p>
              {shown ? (
                <>
                  <strong>{card.meaning || "Chưa có nghĩa. Mở sổ từ để tra và lưu nghĩa."}</strong>
                  <div className="study-actions">
                    {(["again", "good", "easy"] as const).map((g, i) => {
                      const ms = applyGrade(card, g, 0).review!.dueAt;
                      return (
                        <button
                          type="button"
                          className="btn secondary"
                          disabled={busy}
                          key={g}
                          onClick={() => void grade(g)}
                        >
                          {["Quên", "Nhớ", "Dễ"][i]} ·{" "}
                          {ms < 86400000 ? "10 phút" : ms / 86400000 + " ngày"}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <button type="button" className="btn" onClick={() => reveal(true)}>
                  Xem nghĩa
                </button>
              )}
              {error}
            </>
          ) : (
            <p>Không còn từ đến hạn trong bài này.</p>
          )}
        </div>
      )}
      {feedback ? <p className="vocabulary-feedback">{feedback}</p> : null}

      {reviewing ? null : items.length === 0 ? (
        <p className="muted">{t("vocabularyEmpty")}</p>
      ) : (
        <div className="vocabulary-list" role="list" aria-label={t("vocabularyListLabel")}>
          {items.map((item) => (
            <div key={item.id} className="vocabulary-item" role="listitem">
              <div className="vocabulary-item-main">
                <button
                  type="button"
                  className="text-btn vocabulary-word"
                  onClick={() => onWordDraftChange(item.word)}
                >
                  {item.word} · Tra / sửa
                </button>
                <p>{item.meaning}</p>
                {item.segmentIndex !== undefined ? (
                  <p className="muted vocabulary-meta">
                    {t("wordSource", { number: item.segmentIndex + 1 })}
                  </p>
                ) : null}
                {item.segmentText ? <p className="vocabulary-context">{item.segmentText}</p> : null}
              </div>
              <button type="button" className="text-btn" onClick={() => onDelete(item.id)}>
                {t("deleteWord")}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
});

function Lookup({
  language,
  word,
  initial,
  save,
  enabled,
}: {
  language: string;
  word: string;
  initial?: string;
  save: (s: string) => void;
  enabled: boolean;
}) {
  const [meaning, set] = useState(initial ?? "");
  const [status, message] = useState("");
  const ref = useRef<AbortController | null>(null);
  useEffect(() => () => ref.current?.abort(), []);
  async function lookup() {
    ref.current?.abort();
    const ac = new AbortController();
    ref.current = ac;
    const timer = setTimeout(() => ac.abort(), 10000);
    message("Đang tra…");
    try {
      const res = await fetch(lookupUrl(word, language), { signal: ac.signal });
      const data = await res.json();
      const value = data.responseData?.translatedText?.trim();
      if (
        !res.ok ||
        Number(data.responseStatus) !== 200 ||
        !value ||
        /^MYMEMORY WARNING/i.test(value) ||
        value.toLowerCase() === word.toLowerCase()
      )
        throw Error();
      if (ref.current === ac) {
        set(value);
        message("");
      }
    } catch {
      if (ref.current === ac) message("Chưa tra được. Bạn có thể tự nhập nghĩa.");
    } finally {
      clearTimeout(timer);
    }
  }
  return (
    <div className="study-card">
      <input
        aria-label="Nghĩa tiếng Việt"
        placeholder="Nghĩa tiếng Việt"
        value={meaning}
        onChange={(e) => {
          ref.current?.abort();
          ref.current = null;
          message("");
          set(e.target.value);
        }}
      />
      <div className="study-actions">
        <button
          type="button"
          className="btn secondary"
          disabled={!enabled}
          onClick={() => void lookup()}
        >
          Tra nghĩa
        </button>
        <button
          type="button"
          className="btn"
          disabled={!enabled || status === "Đang tra…"}
          onClick={() => save(meaning)}
        >
          Lưu từ
        </button>
      </div>
      <small role="status">{status || "Khi tra, từ hoặc cụm từ được gửi đến MyMemory."}</small>
    </div>
  );
}
