import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { BookCover } from "@/components/book-cover";
import { IconBack, IconCheck, IconClock, IconPlay } from "@/components/icons";
import { LANGUAGE_LABELS, titleFont } from "@/lib/design/labels";
import { formatMinutes, readingMinutes } from "@/lib/design/reading-time";
import { getBookToc, getProgress } from "@/lib/reader/queries";

export default function BookPage({ params }: PageProps<"/books/[id]">) {
  return (
    <AppShell>
      <main className="mx-auto w-full max-w-3xl px-5 pb-16 pt-[max(1rem,env(safe-area-inset-top))] lg:px-9 lg:pt-7">
        <Link href="/" aria-label="서재로" className="grid h-10 w-10 place-items-center rounded-full bg-field">
          <IconBack className="h-4 w-4" />
        </Link>
        <Suspense fallback={<p className="mt-10 text-sm text-muted">불러오는 중…</p>}>
          <Toc params={params} />
        </Suspense>
      </main>
    </AppShell>
  );
}

async function Toc({ params }: { params: PageProps<"/books/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const [toc, pos] = await Promise.all([getBookToc(id), getProgress(id)]);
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
            <IconClock className="h-3 w-3" />
            <b className="text-foreground">
              {verse ? `${toc.chapters.length}편` : formatMinutes(readingMinutes(toc.chars, toc.language))}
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

      <h2 className="mb-1 mt-9 text-[15px] font-bold">{verse ? "차례" : "목차"}</h2>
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
                  <span className={`block truncate text-sm font-bold ${verse ? "font-serif-ko" : titleFont(toc.language)}`}>{c.title}</span>
                  <span className="mt-0.5 block text-[11px] text-muted">
                    {verse ? `${c.sentences}행` : `${c.sentences}문장 · ${formatMinutes(readingMinutes(c.chars, toc.language))}`}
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
    </>
  );
}
