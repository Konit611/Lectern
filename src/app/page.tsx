import Link from "next/link";
import { Suspense } from "react";
import { listBooks } from "@/lib/reader/queries";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-16 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <h1 className="font-serif text-3xl tracking-tight">Lectern</h1>
      <Suspense fallback={<p className="mt-10 text-muted">불러오는 중…</p>}>
        <BookList />
      </Suspense>
    </main>
  );
}

async function BookList() {
  const items = await listBooks();
  if (items.length === 0) {
    return <p className="mt-10 text-muted">아직 책이 없어요</p>;
  }
  return (
    <ul className="mt-8 divide-y divide-line border-y border-line">
      {items.map((b) => (
        <li key={b.id} className="flex items-center gap-4 py-5">
          <Link href={`/books/${b.id}`} className="min-w-0 flex-1">
            <p className="font-serif text-lg leading-snug">{b.title}</p>
            <p className="mt-1 text-sm text-muted">{b.author}</p>
            <div className="mt-3 flex items-center gap-3">
              <div className="h-1 w-24 overflow-hidden rounded-full bg-line" aria-hidden>
                <div className="h-full bg-accent" style={{ width: `${b.percent}%` }} />
              </div>
              <span className="text-xs tabular-nums text-muted">{b.percent}%</span>
            </div>
          </Link>
          <Link
            href={`/books/${b.id}/read`}
            className="shrink-0 rounded-full border border-line bg-surface px-4 py-2 text-sm"
          >
            {b.resumeChapter == null ? "읽기" : "이어 읽기"}
          </Link>
        </li>
      ))}
    </ul>
  );
}
