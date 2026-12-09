// 서재·책 화면의 틀: PC는 왼쪽 메뉴(로고 + 서재 + 하이라이트), 폰은 위에 로고만. 기능이 없는 메뉴는 두지 않는다
import Link from "next/link";
import { IconGrid, IconLectern, IconMarker } from "./icons";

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

const NAV = [
  { key: "library", href: "/", label: "서재", Icon: IconGrid },
  { key: "highlights", href: "/highlights", label: "하이라이트", Icon: IconMarker },
] as const;

export function AppShell({ children, active = "library" }: { children: React.ReactNode; active?: (typeof NAV)[number]["key"] }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-[210px] shrink-0 flex-col bg-side px-4 py-7 lg:flex">
        <div className="mx-2 mb-9">
          <Logo />
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map(({ key, href, label, Icon }) => (
            <Link
              key={key}
              href={href}
              aria-current={active === key ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold ${
                active === key ? "bg-background shadow-[0_2px_10px_rgba(0,0,0,0.05)]" : "text-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** 폰: 위 오른쪽의 하이라이트 버튼 (PC는 왼쪽 메뉴) */
export function HighlightsButton() {
  return (
    <Link href="/highlights" aria-label="하이라이트" className="grid h-10 w-10 place-items-center rounded-full bg-field lg:hidden">
      <IconMarker className="h-[18px] w-[18px]" />
    </Link>
  );
}
