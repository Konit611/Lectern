"use client";
// 읽기 화면: ① 문단 전체 ② 한 문장씩. 두 모드는 "지금 문장"을 공유해서 바꿔도 같은 자리에 있다.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { IconBack, IconCheck, IconNext } from "@/components/icons";
import { saveProgress } from "@/lib/reader/actions";
import type { ChapterContent } from "@/lib/reader/queries";

type Mode = "paragraph" | "sentence";
const FONT_SIZES = ["S", "M", "L"] as const;
type FontSize = (typeof FONT_SIZES)[number];

const PARAGRAPH_TEXT: Record<FontSize, string> = { S: "text-[17px]", M: "text-[19px]", L: "text-[22px]" };
const SENTENCE_TEXT: Record<FontSize, string> = { S: "text-[22px]", M: "text-[26px]", L: "text-[31px]" };

const SAVE_DELAY_MS = 2000;
const HEADER_PX = 64;

// ── 기기별 설정 (localStorage). 서버 렌더에서는 기본값 ──────────────────────────
const prefListeners = new Set<() => void>();
function readPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}
function writePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 저장이 막힌 환경(사생활 보호 모드 등)에서는 이번 화면에서만 쓴다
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
};

export function Reader({ bookId, bookTitle, language, form, totalSentences, chapter, prevChapter, nextChapter, initialSentenceId }: Props) {
  const router = useRouter();
  const ja = language === "ja";
  const verse = form === "verse";
  const serif = ja ? "font-serif-ja" : language === "ko" ? "font-serif-ko" : "font-serif";
  const [mode, setMode] = usePref<Mode>("lectern.mode", ["paragraph", "sentence"], "paragraph");
  const [fontSize, setFontSize] = usePref<FontSize>("lectern.fontSize", FONT_SIZES, "M");
  const [currentId, setCurrentId] = useState(initialSentenceId);
  const [selectedId, setSelectedId] = useState<number | null>(null);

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
  const flush = useCallback(() => {
    const id = latest.current;
    if (saved.current === id) return;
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

  // ── 이동 ────────────────────────────────────────────────────────────────────
  const next = useCallback(() => {
    if (index < all.length - 1) setCurrentId(all[index + 1].id);
    else if (nextChapter != null) goChapter(nextChapter);
  }, [index, all, nextChapter, goChapter]);
  const prev = useCallback(() => {
    if (index > 0) setCurrentId(all[index - 1].id);
    else if (prevChapter != null) goChapter(prevChapter, true);
  }, [index, all, prevChapter, goChapter]);

  useEffect(() => {
    if (mode !== "sentence") return;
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
  }, [mode, next, prev]);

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
    const { left, width } = e.currentTarget.getBoundingClientRect();
    if (e.clientX - left < width * 0.35) prev();
    else next();
  };

  const cycleFont = () => setFontSize(FONT_SIZES[(FONT_SIZES.indexOf(fontSize) + 1) % FONT_SIZES.length]);

  const nextSentence = all[index + 1];
  const chapterPercent = Math.round(((index + 1) / all.length) * 100);
  const atBookEnd = nextChapter == null && index === all.length - 1;
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation(); // 한 문장 모드의 탭 영역으로 번지지 않게
    fn();
  };

  const roundBtn = "grid h-11 w-11 shrink-0 place-items-center rounded-full";
  const yellowBtn = `${roundBtn} bg-accent text-accent-ink shadow-[0_6px_14px_rgba(255,199,44,0.45)]`;

  return (
    <div className="flex min-h-dvh flex-col">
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
            onClick={cycleFont}
            className={`${roundBtn} h-10 w-10 bg-field font-serif text-sm font-bold`}
            aria-label={`글자 크기 ${fontSize}`}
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
          <h1 className={`mb-6 mt-1 text-3xl font-extrabold tracking-tight ${verse ? "font-serif-ko" : ja ? "font-serif-ja" : ""}`}>
            {chapter.title}
          </h1>
          <div className={`${serif} ${ja ? "leading-[1.95]" : "leading-[1.7]"} ${PARAGRAPH_TEXT[fontSize]}`}>
            {chapter.paragraphs.map((p) => (
              <p key={p.no} className={`relative ${verse ? "mb-[1.6em]" : "mb-[1.1em]"} ${ja && !verse ? "indent-[1em]" : ""}`}>
                {p.label && (
                  <span className="mr-2 align-[0.15em] font-sans text-[0.6em] font-bold tabular-nums text-faint sm:absolute sm:right-full sm:top-[0.5em] sm:mr-4 sm:align-baseline">
                    {p.label}
                  </span>
                )}
                {p.sentences.map((s, i) => (
                  // 시: 행마다 한 줄, 길어서 넘어가는 줄은 들여 쓴다
                  <span key={s.id} className={verse ? "block pl-[1.5em] -indent-[1.5em]" : undefined}>
                    {/* 일본어는 문장 사이에 공백을 넣지 않는다 */}
                    {i > 0 && !ja && !verse && " "}
                    <span
                      data-sid={s.id}
                      onClick={() => setSelectedId((cur) => (cur === s.id ? null : s.id))}
                      className={`cursor-pointer rounded-[3px] transition-colors ${
                        selectedId === s.id ? "bg-accent-soft shadow-[0_0_0_2px_var(--accent-soft)]" : ""
                      }`}
                    >
                      {s.text}
                    </span>
                  </span>
                ))}
              </p>
            ))}
          </div>
        </article>
      ) : (
        <div
          className="flex flex-1 cursor-pointer select-none flex-col pb-28"
          onClick={onTap}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          style={{ touchAction: "pan-y" }}
        >
          <div lang={language} className={`mx-auto flex w-full flex-1 flex-col justify-center px-7 py-10 ${ja ? "max-w-[22em]" : "max-w-[38ch]"}`}>
            <p className="mb-4 font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
              {chapter.title}
              {current.label && ` · ${current.label}`}
            </p>
            <p className={`${serif} leading-[1.5] ${SENTENCE_TEXT[fontSize]}`}>{current.text}</p>
            {nextSentence && (
              <p className={`${serif} mt-6 line-clamp-2 text-base leading-relaxed text-faint`} aria-hidden>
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
    </div>
  );
}
