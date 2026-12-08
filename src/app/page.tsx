import Link from "next/link";
import { Suspense } from "react";
import { AppShell, Logo } from "@/components/app-shell";
import { BookCover } from "@/components/book-cover";
import { IconClock, IconPlay } from "@/components/icons";
import { coverDesign } from "@/lib/design/cover";
import { LANGUAGE_LABELS, titleFont } from "@/lib/design/labels";
import { formatMinutes, readingMinutes } from "@/lib/design/reading-time";
import { listBooks, type BookListItem } from "@/lib/reader/queries";


export default function Home(props: PageProps<"/">) {
  return (
    <AppShell>
      <main className="mx-auto w-full max-w-6xl px-5 pb-16 pt-[max(1.25rem,env(safe-area-inset-top))] lg:px-9 lg:pt-7">
        <div className="mb-5 lg:hidden">
          <Logo />
        </div>
        <Suspense fallback={<p className="mt-10 text-sm text-muted">불러오는 중…</p>}>
          <Library {...props} />
        </Suspense>
      </main>
    </AppShell>
  );
}

async function Library({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const all = await listBooks();
  if (all.length === 0) return <p className="mt-10 text-muted">아직 책이 없어요</p>;

  const languages = [...new Set(all.map((b) => b.language))];
  const lang = languages.includes(one(sp.lang) ?? "") ? one(sp.lang)! : null;
  const inLang = lang ? all.filter((b) => b.language === lang) : all;
  const genres = [...new Set(inLang.map((b) => b.genre).filter((g): g is string => !!g))];
  const genre = genres.includes(one(sp.genre) ?? "") ? one(sp.genre)! : null;
  const shown = genre ? inLang.filter((b) => b.genre === genre) : inLang;

  const href = (l: string | null, g: string | null) => {
    const q = new URLSearchParams();
    if (l) q.set("lang", l);
    if (g) q.set("genre", g);
    const s = q.toString();
    return s ? `/?${s}` : "/";
  };

  const reading = shown
    .filter((b) => b.resume)
    .sort((a, b) => (b.readAt?.getTime() ?? 0) - (a.readAt?.getTime() ?? 0));
  const authors = [...new Map(shown.map((b) => [b.author, b])).values()];

  return (
    <>
      {/* 언어(크게) */}
      <nav aria-label="언어" className="no-scrollbar -mx-5 overflow-x-auto px-5">
        <div className="inline-flex gap-1 rounded-full bg-field p-1">
          {[null, ...languages].map((l) => (
            <Link
              key={l ?? "all"}
              href={href(l, null)}
              aria-current={lang === l ? "page" : undefined}
              className={`whitespace-nowrap rounded-full px-5 py-2.5 text-[15px] font-bold transition-colors ${
                lang === l ? "bg-foreground text-background" : "text-muted hover:text-foreground"
              }`}
            >
              {l ? (LANGUAGE_LABELS[l] ?? l) : "전체"}
            </Link>
          ))}
        </div>
      </nav>
      {/* 장르(작게) */}
      {genres.length > 0 && (
        <nav aria-label="장르" className="no-scrollbar -mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5">
          {[null, ...genres].map((g) => (
            <Link
              key={g ?? "all"}
              href={href(lang, g)}
              aria-current={genre === g ? "page" : undefined}
              className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                genre === g ? "border-foreground bg-foreground text-background" : "border-line text-foreground"
              }`}
            >
              {g ?? "모든 장르"}
            </Link>
          ))}
        </nav>
      )}

      {reading.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3.5 text-[15px] font-bold">읽는 중</h2>
          <div className="no-scrollbar -mx-5 flex snap-x gap-3.5 overflow-x-auto px-5 pb-2 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
            {reading.map((b) => (
              <ReadingCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}

      {authors.length > 1 && (
        <section className="mt-9 hidden lg:block">
          <h2 className="mb-1 text-[15px] font-bold">작가</h2>
          <div className="grid grid-cols-3 gap-x-8">
            {authors.map((b) => {
              const d = coverDesign(b);
              const count = shown.filter((x) => x.author === b.author).length;
              return (
                <div key={b.author} className="flex items-center gap-3 border-b border-line py-3">
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold"
                    style={{ background: d.bg, color: d.layout === "serif" ? d.accent : d.fg }}
                  >
                    {monogram(b.author)}
                  </span>
                  <div className="min-w-0">
                    <p className={`truncate text-[13px] font-bold ${titleFont(b.language)}`}>{b.author}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{LANGUAGE_LABELS[b.language] ?? b.language}</p>
                  </div>
                  <span className="relative ml-auto grid h-[34px] min-w-[34px] place-items-center rounded-full border border-line px-2 text-xs font-bold tabular-nums">
                    {count}
                    <i className="absolute -right-px -top-px h-[7px] w-[7px] rounded-full bg-accent" />
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="mt-9">
        <h2 className="mb-1 flex items-baseline justify-between text-[15px] font-bold">
          서재 <span className="text-xs font-semibold text-muted">{shown.length}권</span>
        </h2>
        <div className="grid lg:grid-cols-2 lg:gap-x-8 xl:grid-cols-3">
          {shown.map((b) => (
            <ShelfRow key={b.id} book={b} />
          ))}
        </div>
        {shown.length === 0 && <p className="mt-6 text-sm text-muted">이 조건에 맞는 책이 없어요</p>}
      </section>
    </>
  );
}

function monogram(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  if (/^[A-Za-z]/.test(name)) return words.slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  return name[0];
}

function remaining(b: BookListItem): string {
  const total = readingMinutes(b.chars, b.language);
  return formatMinutes(Math.max(1, Math.round((total * (100 - b.percent)) / 100)));
}

function ReadingCard({ book: b }: { book: BookListItem }) {
  return (
    <div className="grid w-[250px] shrink-0 snap-start grid-cols-[72px_1fr] gap-3.5 rounded-2xl bg-side p-4 lg:w-auto">
      <Link href={`/books/${b.id}`} aria-label={`${b.title} 목차`}>
        <BookCover {...b} className="w-[72px]" showAuthor={false} />
      </Link>
      <div className="min-w-0">
        <p className={`line-clamp-2 text-[15px] font-bold leading-tight ${titleFont(b.language)}`}>{b.title}</p>
        <p className={`mt-1 truncate text-xs text-muted ${titleFont(b.language)}`}>{b.author}</p>
        <p className="mt-2.5 truncate text-xs font-semibold">
          {b.resume?.title} · {b.form === "verse" ? `${b.chapterCount}편` : `${remaining(b)} 남음`}
        </p>
      </div>
      <div className="col-span-2 flex items-center gap-3">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-foreground" style={{ width: `${b.percent}%` }} />
        </div>
        <span className="text-[11px] font-semibold tabular-nums text-muted">{b.percent}%</span>
        <Link
          href={`/books/${b.id}/read`}
          aria-label={`${b.title} 이어 읽기`}
          className="grid h-10 w-10 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_6px_14px_rgba(255,199,44,0.45)]"
        >
          <IconPlay className="ml-0.5 h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

function ShelfRow({ book: b }: { book: BookListItem }) {
  const minutes = readingMinutes(b.chars, b.language);
  return (
    <Link href={`/books/${b.id}`} className="grid grid-cols-[56px_1fr_auto] gap-3.5 border-b border-line py-3.5">
      <BookCover {...b} className="w-14" showAuthor={false} />
      <div className="flex min-w-0 flex-col justify-between">
        <div>
          <p className={`truncate text-sm font-bold ${titleFont(b.language)}`}>{b.title}</p>
          <p className={`mt-0.5 truncate text-xs text-muted ${titleFont(b.language)}`}>{b.author}</p>
        </div>
        <p className="flex items-center gap-1 text-[11px] font-semibold text-muted">
          <IconClock className="h-3 w-3" />
          <b className="text-foreground">{b.form === "verse" ? `${b.chapterCount}편` : formatMinutes(minutes)}</b>
          · {LANGUAGE_LABELS[b.language] ?? b.language}
          {b.genre && ` · ${b.genre}`}
        </p>
      </div>
      <div className="flex items-end">
        <span
          className={`rounded-full px-3.5 py-1.5 text-xs font-bold tabular-nums ${
            b.percent > 0 ? "bg-foreground text-background" : "border border-line text-foreground"
          }`}
        >
          {b.percent > 0 ? `${b.percent}%` : "읽기"}
        </span>
      </div>
    </Link>
  );
}
