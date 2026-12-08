// 서재·책 화면의 틀: PC는 왼쪽 메뉴(로고 + 서재), 폰은 위에 로고만. 기능이 없는 메뉴는 두지 않는다
import Link from "next/link";
import { IconGrid, IconLectern } from "./icons";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 text-[17px] font-extrabold tracking-tight">
      <span className="grid h-8 w-8 place-items-center rounded-[9px] bg-foreground text-accent">
        <IconLectern className="h-[18px] w-[18px]" />
      </span>
      Lectern
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-[210px] shrink-0 flex-col bg-side px-4 py-7 lg:flex">
        <div className="mx-2 mb-9">
          <Logo />
        </div>
        <nav>
          <Link href="/" className="flex items-center gap-3 rounded-xl bg-background px-3.5 py-2.5 text-[13px] font-semibold shadow-[0_2px_10px_rgba(0,0,0,0.05)]">
            <IconGrid className="h-[18px] w-[18px]" />
            서재
          </Link>
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
