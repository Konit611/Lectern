"use client";
// 읽기 화면: ① 문단 전체 ② 한 문장씩. 두 모드는 "지금 문장"을 공유해서 바꿔도 같은 자리에 있다.
import { ExplanationLanguages, ExplanationSheet, locales } from "./explanation-sheet";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { IconBack, IconCheck, IconClose, IconMarker, IconNext, IconNote } from "@/components/icons";
import { HIGHLIGHT_COLOR_KEYS, HIGHLIGHT_COLORS, hlStyle, type HighlightColor } from "@/lib/design/highlight-color";
import { highlightSentence, saveSentenceNote, unhighlightSentence } from "@/lib/highlights/actions";
import type { SavedHighlight } from "@/lib/highlights/store";
import { saveProgress } from "@/lib/reader/actions";
import { saveHighlightColor } from "@/lib/settings/actions";
import type { ChapterContent } from "@/lib/reader/queries";
import { isProseLine, toVerseLines } from "@/lib/reader/verse";

type Mode = "paragraph" | "sentence";
const FONT_SIZES = ["S", "M", "L"] as const;
type FontSize = (typeof FONT_SIZES)[number];

const PARAGRAPH_TEXT: Record<FontSize, string> = { S: "text-[17px]", M: "text-[19px]", L: "text-[22px]" };
const SENTENCE_TEXT: Record<FontSize, string> = { S: "text-[22px]", M: "text-[26px]", L: "text-[31px]" };
// 한 문장 모드의 폭: 글자 크기를 따라간다 (한·중·일 한 줄 약 18자, 라틴 약 24em ≈ 50자) + 좌우 여백 3.5rem
const SENTENCE_WIDTH_CJK: Record<FontSize, string> = {
  S: "max-w-[calc(18*22px+3.5rem)]",
  M: "max-w-[calc(18*26px+3.5rem)]",
  L: "max-w-[calc(18*31px+3.5rem)]",
};
// 시: 시행(30자 이하, PROSE_LINE_CHARS)이 넓은 화면에서는 한 줄에 들어가게. 좁은 화면에서 넘어가면 내어 쓴다
const SENTENCE_WIDTH_VERSE: Record<FontSize, string> = {
  S: "max-w-[calc(30*22px+3.5rem)]",
  M: "max-w-[calc(30*26px+3.5rem)]",
  L: "max-w-[calc(30*31px+3.5rem)]",
};
const SENTENCE_WIDTH_LATIN: Record<FontSize, string> = {
  S: "max-w-[calc(24*22px+3.5rem)]",
  M: "max-w-[calc(24*26px+3.5rem)]",
  L: "max-w-[calc(24*31px+3.5rem)]",
};

const SAVE_DELAY_MS = 2000;
const HEADER_PX = 64;
/** 하이라이트에서 열었을 때, 이만큼 읽어 나가면 그때부터 읽던 위치로 저장한다 */
const PEEK_RESUME_SENTENCES = 10;

// ── 기기별 설정 (localStorage). 서버 렌더에서는 기본값 ──────────────────────────
const memoryPrefs = new Map<string, string>();
const prefListeners = new Set<() => void>();
function readPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = memoryPrefs.get(key) ?? localStorage.getItem(key);
    return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}
function writePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    memoryPrefs.delete(key);
  } catch {
    memoryPrefs.set(key, value);
  }
  prefListeners.forEach((l) => l());
}
function usePref<T extends string>(key: string, allowed: readonly T[], fallback: T): [T, (v: T) => void] {
  const value = useSyncExternalStore(
    (cb) => {
      prefListeners.add(cb);
      return () => prefListeners.delete(cb);
    },
    () => readPref(key, allowed, fallback),
    () => fallback,
  );
  return [value, useCallback((v: T) => writePref(key, v), [key])];
}

// ─────────────────────────────────────────────────────────────────────────────

type Props = {
  bookId: number;
  bookTitle: string;
  /** 책 언어 ('en' | 'ja' | …): 글꼴, 문장 사이 공백, 들여쓰기 */
  language: string;
  /** 'verse'면 행(문장)마다 줄을 바꾸고 연(문단) 사이를 띄운다 */
  form: string;
  totalSentences: number;
  chapter: ChapterContent;
  prevChapter: number | null;
  nextChapter: number | null;
  initialSentenceId: number;
  /** 하이라이트 목록에서 연 문장 (선택된 채로 열고, 잠깐 본 것으로는 읽던 위치를 바꾸지 않는다) */
  peekSentenceId: number | null;
  /** 이 장의 하이라이트 */
  initialHighlights: SavedHighlight[];
  /** 설정의 하이라이트 색 (DB, 모든 기기 공통) */
  highlightColor: HighlightColor;
};

export function Reader({
  bookId,
  bookTitle,
  language,
  form,
  totalSentences,
  chapter,
  prevChapter,
  nextChapter,
  initialSentenceId,
  peekSentenceId,
  initialHighlights,
  highlightColor,
}: Props) {
  const router = useRouter();
  const ja = language === "ja";
  const verse = form === "verse";
  const ko = language === "ko";
  // 한국어는 띄어쓰기 단위로 줄을 바꾼다 (단어 가운데서 끊기지 않게). 일본어는 띄어쓰기가 없어 그대로
  const serif = ja ? "font-serif-ja" : ko ? "font-serif-ko break-keep" : "font-serif";
  const [mode, setMode] = usePref<Mode>("lectern.mode", ["paragraph", "sentence"], "paragraph");
  const [fontSize, setFontSize] = usePref<FontSize>("lectern.fontSize", FONT_SIZES, "M");
  const [locale, chooseLocale] = usePref<(typeof locales)[number]>("lectern.explanationLocale", locales, "en");
  const [explainFor, setExplainFor] = useState<number | null>(null);
  const [hlColor, setHlColor] = useState(highlightColor);
  const [currentId, setCurrentId] = useState(initialSentenceId);
  const [selectedId, setSelectedId] = useState<number | null>(peekSentenceId);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const all = useMemo(
    () =>
      chapter.paragraphs.flatMap((p) =>
        p.sentences.map((s, i) => ({ ...s, label: i === 0 ? p.label : null, paragraphNo: p.no })),
      ),
    [chapter],
  );
  const index = Math.max(0, all.findIndex((s) => s.id === currentId));
  const current = all[index];
  const percent = totalSentences > 0 ? Math.min(100, Math.round(((current.order + 1) / totalSentences) * 100)) : 0;

  const base = `/books/${bookId}/read`;
  const goChapter = useCallback(
    (order: number, atEnd = false) => router.push(`${base}?ch=${order}${atEnd ? "&at=end" : ""}`),
    [router, base],
  );

  // ── 읽던 위치 저장: 바뀐 뒤 2초, 화면을 떠날 때는 바로 ─────────────────────────
  const latest = useRef(currentId);
  const saved = useRef<number | null>(null);
  // 하이라이트에서 열었으면, 그 문장에서 몇 문장 더 읽어 나가기 전까지는 저장하지 않는다
  const peekOrder = useMemo(() => all.find((s) => s.id === peekSentenceId)?.order ?? null, [all, peekSentenceId]);
  const peeking = useRef(peekOrder != null);
  useEffect(() => {
    if (peekOrder != null && current.order >= peekOrder + PEEK_RESUME_SENTENCES) peeking.current = false;
  }, [current.order, peekOrder]);
  const flush = useCallback(() => {
    const id = latest.current;
    if (peeking.current || saved.current === id) return;
    saved.current = id;
    void saveProgress(bookId, id).catch(() => {
      saved.current = null; // 다음 기회에 다시
    });
  }, [bookId]);
  useEffect(() => {
    latest.current = currentId;
    const t = setTimeout(flush, SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [currentId, flush]);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  // ── 하이라이트·메모: 화면에 먼저 반영하고 저장, 실패하면 되돌린다 ─────────────────
  const [marks, setMarks] = useState(() => new Map(initialHighlights.map((h) => [h.sentenceId, h.note])));
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 2500);
  }, []);
  const setMark = (sid: number, note: string | null | undefined) =>
    setMarks((m) => {
      const n = new Map(m);
      if (note === undefined) n.delete(sid);
      else n.set(sid, note);
      return n;
    });
  const toggleHighlight = async (sid: number) => {
    const had = marks.has(sid);
    const before = marks.get(sid);
    if (had) {
      if (before && !window.confirm("메모도 함께 지워져요. 하이라이트를 지울까요?")) return;
      setMark(sid, undefined);
      const ok = await unhighlightSentence(bookId, sid).catch(() => false);
      if (!ok) {
        setMark(sid, before ?? null);
        showToast("지우지 못했어요. 다시 해 주세요");
      }
    } else {
      setMark(sid, null);
      const r = await highlightSentence(bookId, sid).catch(() => null);
      if (!r) {
        setMark(sid, undefined);
        showToast("저장하지 못했어요. 다시 해 주세요");
      } else setMark(sid, r.note);
    }
  };
  const saveNote = async (sid: number, text: string) => {
    const had = marks.has(sid);
    const before = marks.get(sid);
    const clean = text.trim() || null;
    setMark(sid, clean);
    setNoteFor(null);
    const r = await saveSentenceNote(bookId, sid, text).catch(() => null);
    if (!r) {
      setMark(sid, had ? (before ?? null) : undefined);
      showToast("메모를 저장하지 못했어요");
    } else setMark(sid, r.note);
  };

  // ── 이동 ────────────────────────────────────────────────────────────────────
  // 한 문장 모드에서 넘기면 고른 문장(메뉴)은 닫는다
  const next = useCallback(() => {
    setSelectedId(null);
    if (index < all.length - 1) setCurrentId(all[index + 1].id);
    else if (nextChapter != null) goChapter(nextChapter);
  }, [index, all, nextChapter, goChapter]);
  const prev = useCallback(() => {
    setSelectedId(null);
    if (index > 0) setCurrentId(all[index - 1].id);
    else if (prevChapter != null) goChapter(prevChapter, true);
  }, [index, all, prevChapter, goChapter]);

  useEffect(() => {
    if (mode !== "sentence" || noteFor != null || explainFor != null || settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        prev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, next, prev, noteFor, explainFor, settingsOpen]);

  // Esc: 열린 것을 닫는다 (메모 시트 → 설정 → 선택)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (explainFor != null || e.key !== "Escape") return;
      if (noteFor != null) setNoteFor(null);
      else if (settingsOpen) setSettingsOpen(false);
      else setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [noteFor, settingsOpen, explainFor]);

  // ── 문단 모드: 처음과 모드 전환 때 지금 문장으로 스크롤, 스크롤하면 지금 문장 갱신 ───
  const articleRef = useRef<HTMLElement>(null);
  // 문단 모드로 들어올 때 이동할 문장: 처음 열 때는 시작 문장, 모드를 바꿀 때는 그때의 지금 문장
  const scrollTarget = useRef<number | null>(initialSentenceId);
  useLayoutEffect(() => {
    if (mode !== "paragraph" || scrollTarget.current == null) return;
    const target = scrollTarget.current;
    scrollTarget.current = null;
    const el = articleRef.current?.querySelector(`[data-sid="${target}"]`);
    if (el && target !== all[0]?.id) el.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
  }, [mode, all]);
  const switchMode = (m: Mode) => {
    if (m === mode) return;
    scrollTarget.current = currentId;
    setMode(m);
  };

  useEffect(() => {
    if (mode !== "paragraph") return;
    const els = Array.from(articleRef.current?.querySelectorAll<HTMLElement>("[data-sid]") ?? []);
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // 위 막대 바로 아래에 걸친 첫 문장
        const first = els.find((el) => el.getBoundingClientRect().bottom > HEADER_PX + 8);
        if (first) setCurrentId(Number(first.dataset.sid));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [mode, all]);

  // ── 한 문장 모드: 탭(왼쪽 = 이전, 오른쪽 = 다음)과 스와이프 ─────────────────────
  const swipe = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = swipe.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      s.moved = true;
      if (dx < 0) next();
      else prev();
    }
  };
  const onTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (swipe.current?.moved) return;
    // 메뉴가 열려 있으면 넘기지 않고 닫기만 한다
    if (selectedId != null) {
      setSelectedId(null);
      return;
    }
    const { left, width } = e.currentTarget.getBoundingClientRect();
    if (e.clientX - left < width * 0.35) prev();
    else next();
  };

  const pickColor = async (c: HighlightColor) => {
    if (c === hlColor) return;
    const before = hlColor;
    setHlColor(c);
    const ok = await saveHighlightColor(c).catch(() => false);
    if (!ok) {
      setHlColor(before);
      showToast("색을 저장하지 못했어요");
    }
  };

  const nextSentence = all[index + 1];
  const chapterPercent = Math.round(((index + 1) / all.length) * 100);
  const atBookEnd = nextChapter == null && index === all.length - 1;
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation(); // 한 문장 모드의 탭 영역으로 번지지 않게
    fn();
  };

  /** 시는 한 문장이 여러 행에 걸치므로 행마다 조각(text)을 그린다. 메모 점은 마지막 조각에만 */
  const sentenceSpan = (s: { id: number; text: string }, text = s.text, last = true) => (
    <span
      data-sid={s.id}
      onClick={() => setSelectedId((cur) => (cur === s.id ? null : s.id))}
      className={`cursor-pointer rounded-[3px] transition-colors [box-decoration-break:clone] ${marks.has(s.id) ? "hl" : ""} ${
        selectedId === s.id
          ? marks.has(s.id)
            ? "underline decoration-foreground/45 decoration-2 underline-offset-[0.25em]"
            : "bg-field"
          : ""
      }`}
    >
      {text}
      {last && marks.get(s.id) && (
        <span className="ml-1 inline-block h-[0.4em] w-[0.4em] rounded-full bg-foreground/55 align-[0.3em]" aria-label="메모 있음" />
      )}
    </span>
  );

  /** 한 문장 모드의 문장 (시는 행마다 조각으로). 누르면 메뉴, 메모 점은 마지막 조각에 */
  const currentSpan = (text: string, last: boolean) => (
    <span
      onClick={(e) => {
        e.stopPropagation();
        if (swipe.current?.moved) return;
        setSelectedId((cur) => (cur === current.id ? null : current.id));
      }}
      className={`rounded-[3px] [box-decoration-break:clone] ${marks.has(current.id) ? "hl" : ""} ${
        selectedId === current.id
          ? marks.has(current.id)
            ? "underline decoration-foreground/45 decoration-2 underline-offset-[0.25em]"
            : "bg-field"
          : ""
      }`}
    >
      {text}
      {last && marks.get(current.id) && (
        <span className="ml-1.5 inline-block h-[0.3em] w-[0.3em] rounded-full bg-foreground/55 align-[0.35em]" aria-label="메모 있음" />
      )}
    </span>
  );

  const roundBtn = "grid h-11 w-11 shrink-0 place-items-center rounded-full";
  const yellowBtn = `${roundBtn} bg-accent text-accent-ink shadow-[0_6px_14px_rgba(255,199,44,0.45)]`;

  return (
    <div className="flex min-h-dvh flex-col" style={hlStyle(hlColor)}>
      <header className="sticky top-0 z-10 bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-2.5 px-4">
          <Link href="/" aria-label="서재로" title="서재" className={`${roundBtn} h-10 w-10 bg-field`}>
            <IconBack className="h-4 w-4" />
          </Link>
          <Link href={`/books/${bookId}`} className="min-w-0 flex-1" aria-label="목차로">
            <p className={`truncate text-[13px] font-bold ${ja ? "font-serif-ja" : ""}`}>{bookTitle}</p>
            <p className="truncate text-[11px] text-muted">
              {chapter.title} · {mode === "sentence" ? `${index + 1} / ${all.length}` : `${percent}%`}
            </p>
          </Link>
          <button
            type="button"
            onClick={() => setSettingsOpen((o) => !o)}
            className={`${roundBtn} h-10 w-10 font-serif text-sm font-bold ${settingsOpen ? "bg-foreground text-background" : "bg-field"}`}
            aria-label="보기 설정 (글자 크기, 하이라이트 색, 해설 언어)"
            aria-expanded={settingsOpen}
          >
            Aa
          </button>
          <button
            type="button"
            onClick={() => switchMode(mode === "paragraph" ? "sentence" : "paragraph")}
            className="h-10 shrink-0 rounded-full bg-foreground px-4 text-xs font-bold text-background"
            aria-label={`읽기 모드: ${mode === "paragraph" ? "문단" : "한 문장씩"} (눌러서 바꾸기)`}
          >
            {mode === "paragraph" ? "문단" : "문장"}
          </button>
        </div>
      </header>

      {mode === "paragraph" ? (
        <article ref={articleRef} lang={language} className="mx-auto w-full max-w-[65ch] flex-1 px-6 pb-36 pt-6 sm:pl-12">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted">{bookTitle}</p>
          <h1 className={`mt-1 text-3xl font-extrabold tracking-tight ${verse ? "font-serif-ko" : ja ? "font-serif-ja" : ""} ${chapter.originalTitle ? "" : "mb-6"}`}>
            {chapter.title}
          </h1>
          {/* 초판에 인쇄된 제목 (예: 自畵像) */}
          {chapter.originalTitle && <p className={`${serif} mb-6 mt-1 text-[15px] text-muted`}>{chapter.originalTitle}</p>}
          <div className={`${serif} ${ja ? "leading-[1.95]" : "leading-[1.7]"} ${PARAGRAPH_TEXT[fontSize]}`}>
            {chapter.paragraphs.map((p) => (
              <p key={p.no} className={`relative ${verse ? "mb-[1.6em]" : "mb-[1.1em]"} ${ja && !verse ? "indent-[1em]" : ""}`}>
                {p.label && (
                  <span className="mr-2 align-[0.15em] font-sans text-[0.6em] font-bold tabular-nums text-faint sm:absolute sm:right-full sm:top-[0.5em] sm:mr-4 sm:align-baseline">
                    {p.label}
                  </span>
                )}
                {verse
                  ? // 시: 행마다 한 줄, 길어서 넘어가는 줄은 들여 쓴다. 문장은 여러 행에 걸치거나 한 행에 여럿일 수 있다
                    toVerseLines(p.sentences).map((line, li) => (
                      // 산문시처럼 아주 긴 행은 내어쓰기 없이 문단처럼
                      <span
                        key={li}
                        className={
                          isProseLine(line) ? "block" : "block pl-[1.5em] -indent-[1.5em]"
                        }
                      >
                        {line.map((seg, i) => (
                          <Fragment key={`${seg.s.id}-${seg.part}`}>
                            {i > 0 && " "}
                            {sentenceSpan(seg.s, seg.text, seg.last)}
                          </Fragment>
                        ))}
                      </span>
                    ))
                  : p.sentences.map((s, i) => (
                      <Fragment key={s.id}>
                        {/* 일본어는 문장 사이에 공백을 넣지 않는다 */}
                        {i > 0 && !ja && " "}
                        {sentenceSpan(s)}
                      </Fragment>
                    ))}
              </p>
            ))}
          </div>
          {/* 시 끝의 날짜: 작게, 오른쪽 */}
          {chapter.date && <p className={`${serif} mt-2 text-right text-sm tabular-nums text-muted`}>{chapter.date}</p>}
        </article>
      ) : (
        <div
          className="flex flex-1 cursor-pointer select-none flex-col pb-28"
          onClick={onTap}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          style={{ touchAction: "pan-y" }}
        >
          <div lang={language} className={`mx-auto flex w-full flex-1 flex-col justify-center px-7 py-10 ${(verse ? SENTENCE_WIDTH_VERSE : ja || ko ? SENTENCE_WIDTH_CJK : SENTENCE_WIDTH_LATIN)[fontSize]}`}>
            <p className="mb-4 font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
              {chapter.title}
              {current.label && ` · ${current.label}`}
            </p>
            {/* 시의 문장은 여러 행일 수 있다 ("\n") */}
            <p className={`${serif} whitespace-pre-line leading-[1.5] ${SENTENCE_TEXT[fontSize]}`}>
              {/* 문장을 누르면 메뉴, 문장 밖 빈 곳을 누르면 넘기기 */}
              {verse
                ? // 시: 행마다 한 줄, 화면이 좁아 넘어가는 줄은 내어 써서 시의 행 바꿈과 구분한다
                  toVerseLines([{ ...current, continuesLine: false }]).map((line, li) => (
                    <span key={li} className={isProseLine(line) ? "block" : "block pl-[1.5em] -indent-[1.5em]"}>
                      {currentSpan(line[0].text, line[0].last)}
                    </span>
                  ))
                : currentSpan(current.text, true)}
            </p>
            {index === all.length - 1 && chapter.date && (
              <p className={`${serif} mt-4 text-right text-sm tabular-nums text-muted`}>{chapter.date}</p>
            )}
            {nextSentence && (
              <p className={`${serif} mt-6 line-clamp-2 whitespace-pre-line text-base leading-relaxed text-faint`} aria-hidden>
                {nextSentence.text}
              </p>
            )}
          </div>
        </div>
      )}

      {/* 아래 막대: 진행 + 이동 */}
      <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-background/95 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3.5 px-5">
          {mode === "sentence" && (
            <button type="button" onClick={stop(prev)} aria-label="이전 문장" className={`${roundBtn} bg-field`}>
              <IconBack className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="h-1 overflow-hidden rounded-full bg-line" aria-hidden>
              <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${chapterPercent}%` }} />
            </div>
            <p className="mt-1.5 flex justify-between text-[11px] font-semibold tabular-nums text-muted">
              <span className="truncate">
                {chapter.title} · {mode === "sentence" ? `${index + 1} / ${all.length}` : `이 장 ${chapterPercent}%`}
              </span>
              <span>{percent}%</span>
            </p>
          </div>
          {mode === "sentence" ? (
            atBookEnd ? (
              <Link href="/" aria-label="다 읽었어요, 서재로" className={yellowBtn}>
                <IconCheck className="h-4 w-4" />
              </Link>
            ) : (
              <button type="button" onClick={stop(next)} aria-label="다음 문장" className={yellowBtn}>
                <IconNext className="h-4 w-4" />
              </button>
            )
          ) : nextChapter != null ? (
            <Link href={`${base}?ch=${nextChapter}`} aria-label="다음 장" className={yellowBtn}>
              <IconNext className="h-4 w-4" />
            </Link>
          ) : (
            <Link href="/" aria-label="다 읽었어요, 서재로" className={yellowBtn}>
              <IconCheck className="h-4 w-4" />
            </Link>
          )}
        </div>
      </footer>

      {/* 보기 설정: 글자 크기 + 하이라이트 색 */}
      {settingsOpen && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setSettingsOpen(false)} aria-hidden />
          <div
            role="dialog"
            aria-label="보기 설정"
            className="fixed right-4 top-[calc(env(safe-area-inset-top)+4.25rem)] z-30 max-h-[calc(100dvh-6rem)] w-64 overflow-y-auto rounded-2xl bg-background p-4 shadow-[0_12px_40px_rgba(0,0,0,0.18)] ring-1 ring-line"
          >
            <p className="text-[11px] font-bold text-muted">글자 크기</p>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-full bg-field p-1">
              {FONT_SIZES.map((f, i) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFontSize(f)}
                  aria-pressed={fontSize === f}
                  className={`h-8 rounded-full font-serif font-bold ${["text-xs", "text-sm", "text-base"][i]} ${
                    fontSize === f ? "bg-foreground text-background" : "text-muted"
                  }`}
                >
                  가
                </button>
              ))}
            </div>
            <p className="mt-4 text-[11px] font-bold text-muted">하이라이트 색</p>
            <div className="mt-2 flex justify-between">
              {HIGHLIGHT_COLOR_KEYS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => void pickColor(c)}
                  aria-pressed={hlColor === c}
                  aria-label={HIGHLIGHT_COLORS[c].label}
                  title={HIGHLIGHT_COLORS[c].label}
                  className={`grid h-9 w-9 place-items-center rounded-full ${hlColor === c ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""}`}
                  style={{ background: HIGHLIGHT_COLORS[c].value }}
                >
                  {hlColor === c && <IconCheck className="h-4 w-4 text-[#111]" />}
                </button>
              ))}
            </div>
            <p className="mt-4 mb-2 text-[11px] font-bold text-muted">해설 언어</p>
            <ExplanationLanguages locale={locale} choose={chooseLocale} />
          </div>
        </>
      )}

      {/* 고른 문장의 메뉴 (두 모드 공통) */}
      {selectedId != null && noteFor == null && explainFor == null && (
        <div className="fixed inset-x-0 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4.75rem)] z-20 px-4">
          <div className="mx-auto max-w-md rounded-2xl bg-foreground text-background shadow-[0_12px_32px_rgba(0,0,0,0.25)]">
            {marks.get(selectedId) && (
              <button
                type="button"
                onClick={() => setNoteFor(selectedId)}
                className="line-clamp-3 w-full whitespace-pre-wrap border-b border-background/15 px-4 pb-2.5 pt-3 text-left text-[13px] leading-relaxed"
              >
                {marks.get(selectedId)}
              </button>
            )}
            <div className="flex items-center gap-1 p-1.5">
              <button
                type="button"
                onClick={() => setExplainFor(selectedId)}
                aria-haspopup="dialog"
                className="flex h-10 shrink-0 items-center justify-center gap-1 rounded-xl bg-accent px-3 text-[13px] font-bold text-accent-ink"
              >
                해설
              </button>
              <button
                type="button"
                onClick={() => void toggleHighlight(selectedId)}
                aria-label={marks.has(selectedId) ? "하이라이트 해제" : "하이라이트"}
                aria-pressed={marks.has(selectedId)}
                className="flex h-10 grow items-center justify-center gap-2 rounded-xl text-xs font-bold whitespace-nowrap hover:bg-background/10 sm:text-[13px]"
              >
                <IconMarker className="hidden h-4 w-4 sm:block" />
                {marks.has(selectedId) ? "하이라이트 해제" : "하이라이트"}
              </button>
              <button
                type="button"
                onClick={() => setNoteFor(selectedId)}
                className="flex h-10 grow items-center justify-center gap-2 rounded-xl text-xs font-bold whitespace-nowrap hover:bg-background/10 sm:text-[13px]"
              >
                <IconNote className="hidden h-4 w-4 sm:block" />
                {marks.get(selectedId) ? "메모 고치기" : "메모"}
              </button>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="닫기"
                className="grid h-10 w-10 place-items-center rounded-xl hover:bg-background/10"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {explainFor != null && (
        <ExplanationSheet
          key={explainFor}
          sentenceId={explainFor}
          original={all.find(s => s.id === explainFor)?.text ?? ""}
          language={language}
          serif={serif}
          size={PARAGRAPH_TEXT[fontSize]}
          locale={locale}
          choose={chooseLocale}
          onDismiss={() => setExplainFor(null)}
        />
      )}

      {noteFor != null && (
        <NoteSheet
          key={noteFor}
          sentence={all.find((s) => s.id === noteFor)?.text ?? ""}
          serif={serif}
          initial={marks.get(noteFor) ?? ""}
          onCancel={() => setNoteFor(null)}
          onSave={(text) => void saveNote(noteFor, text)}
        />
      )}

      {toast && (
        <p
          role="status"
          className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.75rem)] z-40 mx-auto w-fit rounded-full bg-foreground px-4 py-2 text-xs font-bold text-background shadow-lg"
        >
          {toast}
        </p>
      )}
    </div>
  );
}

/** 메모 쓰기: 아래에서 올라오는 시트 */
function NoteSheet({
  sentence,
  serif,
  initial,
  onCancel,
  onSave,
}: {
  sentence: string;
  serif: string;
  initial: string;
  onCancel: () => void;
  onSave: (text: string) => void;
}) {
  const [text, setText] = useState(initial);
  const changed = text.trim() !== initial.trim();
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/35 sm:items-center" onClick={onCancel}>
      <form
        role="dialog"
        aria-label="메모"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) onSave(text);
          else onCancel();
        }}
        className="w-full max-w-lg rounded-t-3xl bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
      >
        <p className={`${serif} line-clamp-4 whitespace-pre-line border-l-[3px] border-hl pl-3 text-[15px] leading-relaxed text-muted`}>{sentence}</p>
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
          }}
          maxLength={2000}
          rows={4}
          placeholder="이 문장에 대한 생각"
          className="mt-4 w-full resize-none rounded-2xl bg-field px-4 py-3 text-[15px] leading-relaxed outline-none placeholder:text-faint focus:ring-2 focus:ring-foreground/20"
        />
        <div className="mt-3 flex items-center gap-2">
          {initial && (
            <button type="button" onClick={() => onSave("")} className="h-11 rounded-full px-3 text-xs font-bold text-muted">
              메모 지우기
            </button>
          )}
          <button type="button" onClick={onCancel} className="ml-auto h-11 rounded-full px-4 text-sm font-bold text-muted">
            취소
          </button>
          <button
            type="submit"
            className="h-11 rounded-full bg-accent px-6 text-sm font-bold text-accent-ink shadow-[0_6px_14px_rgba(255,199,44,0.45)]"
          >
            저장
          </button>
        </div>
      </form>
    </div>
  );
}
