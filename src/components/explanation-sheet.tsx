"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconClose } from "./icons";
import type { Locale, Answer } from "@/lib/explanations/core";

export const locales = ["en", "ko", "ja"] as const;
const labels = { en: "English", ko: "한국어", ja: "日本語" };
type Choice = { locale: Locale; choose: (value: Locale) => void };

export function ExplanationLanguages({ locale, choose }: Choice) {
  return (
    <div role="group" aria-label="해설 언어" className="grid grid-cols-3 gap-1 rounded-full bg-field p-1">
      {locales.map((l) => (
        <button
          type="button"
          key={l}
          lang={l}
          aria-pressed={locale === l}
          onClick={() => choose(l)}
          className={`h-9 rounded-full text-xs font-bold ${locale === l ? "bg-foreground text-background" : "hover:bg-foreground/5"}`}
        >
          {labels[l]}
        </button>
      ))}
    </div>
  );
}

type Props = Choice & {
  sentenceId: number;
  original: string;
  language: string;
  serif: string;
  size: string;
  onDismiss: () => void;
};

type Results = Partial<Record<Locale, Answer>>;

export function ExplanationSheet({ sentenceId, original, language, serif, size, locale, choose, onDismiss }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [results, setResults] = useState<Results | "loading" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useLayoutEffect(() => {
    const el = dialog.current!;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    el.showModal();
    return () => {
      el.close();
      root.style.overflow = previous;
    };
  }, []);

  useLayoutEffect(() => {
    content.current?.scrollTo(0, 0);
  }, [locale]);

  useEffect(() => {
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      request.abort();
      setResults("error");
    }, 12000);
    fetch(`/api/explanations?sentence=${sentenceId}`, { signal: request.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw Error("조회 실패");
        const data: Results = await response.json();
        if (!request.signal.aborted) setResults(data);
      })
      .catch(() => { if (!request.signal.aborted) setResults("error"); })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [sentenceId, attempt]);

  const answer = typeof results === "object" ? results[locale] : undefined;
  const available = locales.filter(l => typeof results === "object" && results[l]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="explanation-title"
      className="fixed inset-0 mx-auto mt-auto mb-0 w-full max-w-lg max-h-[90dvh] rounded-t-3xl bg-background text-foreground shadow-xl backdrop:bg-black/40 sm:my-auto sm:rounded-3xl"
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}
      onClick={event => { if (event.target === event.currentTarget) onDismiss(); }}
    >
      <div className="flex max-h-[90dvh] flex-col">
        <header className="shrink-0 border-b border-line px-5 pt-3 pb-4">
          <div className="mb-2 flex items-center gap-2">
            <h2 id="explanation-title" className="text-lg font-extrabold">문장 해설</h2>
            <span className="rounded-md bg-accent-soft px-2 py-1 text-[11px] font-bold">AI 작성</span>
            <button type="button" aria-label="해설 닫기" onClick={onDismiss}
              className="ml-auto grid h-10 w-10 place-items-center rounded-full hover:bg-field">
              <IconClose className="h-4 w-4" />
            </button>
          </div>
          <ExplanationLanguages locale={locale} choose={choose} />
        </header>
        <div ref={content} className="min-h-0 overflow-y-auto overscroll-contain px-5 pt-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] [overflow-wrap:anywhere]">
          <blockquote lang={language} className={`mb-5 border-l-[3px] border-accent pl-4 whitespace-pre-wrap leading-relaxed ${serif} ${size}`}>
            {original}
          </blockquote>
          <div aria-live="polite" aria-atomic="true">
            {results === "loading" ? <p role="status">해설을 불러오는 중…</p>
              : results === "error" ? (
                <div role="alert">
                  <p>해설을 불러오지 못했어요.</p>
                  <button type="button" className="mt-3 rounded-full bg-foreground px-4 py-3 text-sm font-bold text-background"
                    onClick={() => { setResults("loading"); setAttempt(a => a + 1); }}>
                    다시 불러오기
                  </button>
                </div>
              ) : answer ? (
                <>
                  <p lang={locale} className={`whitespace-pre-wrap leading-[1.8] ${size}`}>{answer.body}</p>
                  {answer.reflection && (
                    <section className="mt-5 rounded-2xl bg-field p-4">
                      <h3 className="mb-2 text-xs font-bold">생각해 보기</h3>
                      <p lang={locale} className={`leading-relaxed ${size}`}>{answer.reflection}</p>
                    </section>
                  )}
                </>
              ) : (
                <div className="rounded-2xl bg-field p-4 text-sm leading-relaxed">
                  <p>{available.length ? "이 언어의 해설은 아직 준비 중이에요." : "이 문장의 해설은 아직 준비 중이에요."}</p>
                  {available.length > 0 && <p className="mt-2 font-bold">읽을 수 있는 해설 · {available.map(l => labels[l]).join(" · ")}</p>}
                </div>
              )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
