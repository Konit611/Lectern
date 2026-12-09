import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { EmptyHighlights, HighlightEntry } from "@/components/highlight-list";
import { IconBack } from "@/components/icons";
import { getDb } from "@/db";
import { hlStyle } from "@/lib/design/highlight-color";
import { listHighlights } from "@/lib/highlights/store";
import { getHighlightColor } from "@/lib/settings/store";

export const metadata = { title: "하이라이트 · Lectern" };

/** 모든 책의 하이라이트, 최근 순 (S11) */
export default function HighlightsPage() {
  return (
    <AppShell active="highlights">
      <main className="mx-auto w-full max-w-3xl px-5 pb-16 pt-[max(1rem,env(safe-area-inset-top))] lg:px-9 lg:pt-7">
        <div className="flex items-center gap-3">
          <Link href="/" aria-label="서재로" className="grid h-10 w-10 place-items-center rounded-full bg-field lg:hidden">
            <IconBack className="h-4 w-4" />
          </Link>
          <h1 className="text-2xl font-extrabold tracking-tight">하이라이트</h1>
        </div>
        <Suspense fallback={<p className="mt-10 text-sm text-muted">불러오는 중…</p>}>
          <All />
        </Suspense>
      </main>
    </AppShell>
  );
}

async function All() {
  const [items, hlColor] = await Promise.all([listHighlights(getDb()), getHighlightColor(getDb())]);
  if (items.length === 0) return <EmptyHighlights />;
  return (
    <>
      <p className="mt-2 text-xs font-semibold text-muted">
        {items.length}개 · 책 {new Set(items.map((h) => h.bookId)).size}권
      </p>
      <ul className="mt-2" style={hlStyle(hlColor)}>
        {items.map((h) => (
          <HighlightEntry key={h.sentenceId} h={h} showBook />
        ))}
      </ul>
    </>
  );
}
