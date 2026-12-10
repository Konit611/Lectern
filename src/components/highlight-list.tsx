// 모아 보기 항목 (S11): 색 막대 + 문장 + 메모. 누르면 그 문장이 선택된 채로 읽기 화면이 열린다
import Link from "next/link";
import type { HighlightItem } from "@/lib/highlights/store";

const SERIF: Record<string, string> = { ja: "font-serif-ja", ko: "font-serif-ko" };

export function HighlightEntry({ h, showBook }: { h: HighlightItem; showBook: boolean }) {
  return (
    <li>
      <Link
        href={`/books/${h.bookId}/read?ch=${h.chapterOrder}&s=${h.sentenceId}`}
        className="block border-b border-line py-4"
      >
        {showBook && (
          <p className="mb-2 truncate text-[11px] font-semibold text-muted">
            <b className={`text-foreground ${SERIF[h.language] ?? ""}`}>{h.bookTitle}</b> · {h.chapterTitle}
          </p>
        )}
        <p
          lang={h.language}
          className={`whitespace-pre-line border-l-[3px] border-hl pl-3.5 text-[16px] leading-[1.65] ${SERIF[h.language] ?? "font-serif"}`}
        >
          {h.text}
        </p>
        {h.note && <p className="mt-2.5 whitespace-pre-wrap pl-[17px] text-[13px] leading-relaxed text-muted">{h.note}</p>}
      </Link>
    </li>
  );
}

/** 책 하나: 장별로 묶는다 */
export function BookHighlights({ items, verse }: { items: HighlightItem[]; verse: boolean }) {
  if (items.length === 0) return <EmptyHighlights />;
  const groups: { title: string; items: HighlightItem[] }[] = [];
  for (const h of items) {
    const g = groups[groups.length - 1];
    if (g && g.title === h.chapterTitle) g.items.push(h);
    else groups.push({ title: h.chapterTitle, items: [h] });
  }
  return (
    <div>
      {groups.map((g, i) => (
        <section key={i} className="mt-6 first:mt-3">
          <h3 className={`text-xs font-bold text-muted ${verse ? "font-serif-ko" : ""}`}>{g.title}</h3>
          <ul>
            {g.items.map((h) => (
              <HighlightEntry key={h.sentenceId} h={h} showBook={false} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function EmptyHighlights() {
  return (
    <p className="mt-8 text-sm leading-relaxed text-muted">
      아직 하이라이트가 없어요.
      <br />
      읽다가 마음에 드는 문장을 눌러 남겨 보세요.
    </p>
  );
}
