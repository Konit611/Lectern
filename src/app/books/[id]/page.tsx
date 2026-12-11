import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppShell, HighlightsButton } from "@/components/app-shell";
import { BookCover } from "@/components/book-cover";
import { BookHighlights } from "@/components/highlight-list";
import { IconBack, IconCheck, IconPlay } from "@/components/icons";
import { hlStyle } from "@/lib/design/highlight-color";
import { LANGUAGE_LABELS, titleFont } from "@/lib/design/labels";
import { getDb } from "@/db";
import { listHighlights } from "@/lib/highlights/store";
import { getBookToc, getProgress } from "@/lib/reader/queries";
import { getHighlightColor } from "@/lib/settings/store";

export default function BookPage({ params, searchParams }: PageProps<"/books/[id]">) {
  return (
    <AppShell>
      <main className="mx-auto w-full max-w-3xl px-5 pb-16 pt-[max(1rem,env(safe-area-inset-top))] lg:px-9 lg:pt-7">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="서재로" className="grid h-10 w-10 place-items-center rounded-full bg-field">
            <IconBack className="h-4 w-4" />
          </Link>
          <HighlightsButton />
        </div>
        <Suspense fallback={<p className="mt-10 text-sm text-muted">불러오는 중…</p>}>
          <Toc params={params} searchParams={searchParams} />
        </Suspense>
      </main>
    </AppShell>
  );
}

async function Toc({ params, searchParams }: Pick<PageProps<"/books/[id]">, "params" | "searchParams">) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const tab = (await searchParams).tab === "highlights" ? "highlights" : "toc";
  const [toc, pos, marks, hlColor] = await Promise.all([
    getBookToc(id),
    getProgress(id),
    listHighlights(getDb(), { bookId: id }),
    getHighlightColor(getDb()),
  ]);
  if (!toc) notFound();

  const verse = toc.form === "verse";
  const readOrder = pos ? toc.chapters.find((c) => c.order === pos.chapterOrder) : null;
  const percent =
    pos && toc.totalSentences > 0
      ? Math.round(((toc.chapters.filter((c) => c.order < pos.chapterOrder).reduce((n, c) => n + c.sentences, 0) + 1) / toc.totalSentences) * 100)
      : 0;

  return (
    <>
      <div className="mt-6 flex items-end gap-5">
        <BookCover {...toc} className="w-28 sm:w-36" />
        <div className="min-w-0 pb-1">
          <h1 className={`text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl ${titleFont(toc.language)}`}>{toc.title}</h1>
          <p className={`mt-1.5 text-sm text-muted ${titleFont(toc.language)}`}>{toc.author}</p>
          <p className="mt-3 flex flex-wrap items-center gap-1 text-[11px] font-semibold text-muted">
            <b className="text-foreground">
              {verse ? `${toc.chapters.length}편` : `${toc.chapters.length}장`}
            </b>
            · {LANGUAGE_LABELS[toc.language] ?? toc.language}
            {toc.genre && ` · ${toc.genre}`}
          </p>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-4">
        <div className="flex-1">
          <div className="h-1 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-foreground" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-[11px] font-semibold text-muted">
            {readOrder ? `${percent}% · ${readOrder.title} 읽는 중` : "아직 읽지 않았어요"}
          </p>
        </div>
        <Link
          href={`/books/${toc.id}/read`}
          aria-label={pos ? "이어 읽기" : "처음부터 읽기"}
          className="grid h-14 w-14 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_8px_18px_rgba(255,199,44,0.45)]"
        >
          <IconPlay className="ml-1 h-5 w-5" />
        </Link>
      </div>

      <nav aria-label="보기" className="mt-9 flex gap-5 border-b border-line">
        {(
          [
            ["toc", verse ? "차례" : "목차", `/books/${toc.id}`],
            ["highlights", `하이라이트 ${marks.length}`, `/books/${toc.id}?tab=highlights`],
          ] as const
        ).map(([key, label, href]) => (
          <Link
            key={key}
            href={href}
            replace
            scroll={false}
            aria-current={tab === key ? "page" : undefined}
            className={`-mb-px border-b-2 pb-2.5 text-[15px] font-bold ${
              tab === key ? "border-foreground text-foreground" : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tab === "highlights" ? (
        <div style={hlStyle(hlColor)}>
          <BookHighlights items={marks} verse={verse} />
        </div>
      ) : (
        <ol>
          {toc.chapters.map((c, i) => {
            const done = pos != null && c.order < pos.chapterOrder;
            const current = pos?.chapterOrder === c.order;
            return (
              <li key={c.order}>
                <Link href={`/books/${toc.id}/read?ch=${c.order}`} className="flex items-center gap-3.5 border-b border-line py-3">
                  <span
                    className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${
                      done ? "bg-foreground text-background" : current ? "bg-accent text-accent-ink" : "bg-field text-foreground"
                    }`}
                  >
                    {done ? <IconCheck className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-bold ${verse ? "font-serif-ko" : titleFont(toc.language)}`}>
                      {c.title}
                      {c.originalTitle && <span className="ml-1.5 font-normal text-muted">{c.originalTitle}</span>}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted">
                      {verse ? (c.prosePoem ? `산문시 · ${c.sentences}문장` : `${c.lines}행`) : `${c.sentences}문장`}
                    </span>
                  </span>
                  {current && (
                    <span className="shrink-0 rounded-full bg-foreground px-3 py-1.5 text-[11px] font-bold text-background">이어 읽기</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
