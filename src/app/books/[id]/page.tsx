import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getBookToc, getProgress } from "@/lib/reader/queries";

export default function BookPage({ params }: PageProps<"/books/[id]">) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <Link href="/" className="text-sm text-muted">
        ← 책 목록
      </Link>
      <Suspense fallback={<p className="mt-10 text-muted">불러오는 중…</p>}>
        <Toc params={params} />
      </Suspense>
    </main>
  );
}

async function Toc({ params }: { params: PageProps<"/books/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const [toc, pos] = await Promise.all([getBookToc(id), getProgress(id)]);
  if (!toc) notFound();

  return (
    <>
      <h1 className="mt-6 font-serif text-3xl leading-tight tracking-tight">{toc.title}</h1>
      <p className="mt-2 text-muted">{toc.author}</p>
      <Link
        href={`/books/${toc.id}/read`}
        className="mt-6 inline-block rounded-full bg-foreground px-5 py-2.5 text-sm text-background"
      >
        {pos ? "이어 읽기" : "처음부터 읽기"}
      </Link>
      <ol className="mt-10 divide-y divide-line border-y border-line">
        {toc.chapters.map((c) => (
          <li key={c.order}>
            <Link
              href={`/books/${toc.id}/read?ch=${c.order}`}
              className="flex items-baseline justify-between gap-4 py-4"
            >
              <span className="font-serif text-lg">
                {c.title}
                {pos?.chapterOrder === c.order && <span className="ml-2 text-xs text-accent">읽는 중</span>}
              </span>
              <span className="text-xs tabular-nums text-muted">{c.sentences}{toc.form === "verse" ? "행" : "문장"}</span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
