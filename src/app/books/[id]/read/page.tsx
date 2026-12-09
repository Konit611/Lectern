import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Reader } from "@/components/reader";
import { getDb } from "@/db";
import { highlightsForChapter } from "@/lib/highlights/store";
import { getHighlightColor } from "@/lib/settings/store";
import { getBookToc, getChapter, getProgress } from "@/lib/reader/queries";

export default function ReadPage(props: PageProps<"/books/[id]/read">) {
  return (
    <Suspense fallback={<p className="mx-auto mt-24 text-muted">불러오는 중…</p>}>
      <ReadContent {...props} />
    </Suspense>
  );
}

/**
 * 어느 장을 열고 어느 문장에서 시작할지:
 * - `?ch=N` 이 있으면 그 장, 없으면 읽던 장(없으면 첫 장)
 * - 시작 문장: `?s=<id>` → 읽던 문장(이 장일 때) → `?at=end`면 장의 마지막 문장 → 장의 첫 문장
 */
async function ReadContent({ params, searchParams }: PageProps<"/books/[id]/read">) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  // 장 번호가 주소에 있으면 본문도 목차·진행 위치와 함께 불러온다 (DB 왕복을 줄인다)
  const chParam = one(sp.ch);
  const requested = chParam != null && /^\d+$/.test(chParam) ? Number(chParam) : null;
  const [toc, pos, early, earlyHl, hlColor] = await Promise.all([
    getBookToc(id),
    getProgress(id),
    requested != null ? getChapter(id, requested) : null,
    requested != null ? highlightsForChapter(getDb(), id, requested) : null,
    getHighlightColor(getDb()),
  ]);
  if (!toc || toc.chapters.length === 0) notFound();

  const chapterOrder = requested ?? pos?.chapterOrder ?? toc.chapters[0].order;
  const tocIndex = toc.chapters.findIndex((c) => c.order === chapterOrder);
  if (tocIndex < 0) notFound();
  const [chapter, highlights] = await Promise.all([
    early ?? getChapter(id, chapterOrder),
    earlyHl ?? highlightsForChapter(getDb(), id, chapterOrder),
  ]);
  if (!chapter) notFound();

  const ids = chapter.paragraphs.flatMap((p) => p.sentences.map((s) => s.id));
  const sParam = Number(one(sp.s));
  // 하이라이트에서 연 문장: 선택된 채로 열고, 잠깐 본 것으로는 읽던 위치를 바꾸지 않는다
  const peekSentenceId = ids.includes(sParam) ? sParam : null;
  const initialSentenceId = ids.includes(sParam)
    ? sParam
    : pos && ids.includes(pos.sentenceId)
      ? pos.sentenceId
      : one(sp.at) === "end"
        ? ids[ids.length - 1]
        : ids[0];

  return (
    <Reader
      // 장이 바뀌면 상태를 새로 시작한다
      key={`${id}-${chapterOrder}`}
      bookId={toc.id}
      bookTitle={toc.title}
      language={toc.language}
      form={toc.form}
      totalSentences={toc.totalSentences}
      chapter={chapter}
      prevChapter={toc.chapters[tocIndex - 1]?.order ?? null}
      nextChapter={toc.chapters[tocIndex + 1]?.order ?? null}
      initialSentenceId={initialSentenceId}
      peekSentenceId={peekSentenceId}
      initialHighlights={highlights}
      highlightColor={hlColor}
    />
  );
}
