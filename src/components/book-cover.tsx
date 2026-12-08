// 자동 생성 표지 (이미지 없음). 크기는 바깥에서 너비로 정하고, 글자는 표지 너비 기준(cqw)
import { coverDesign } from "@/lib/design/cover";

type Props = {
  title: string;
  author: string;
  language: string;
  form: string;
  /** Tailwind 너비 클래스 (예: "w-24") */
  className?: string;
  showAuthor?: boolean;
};

const FONT: Record<string, string> = {
  stack: '"Helvetica Neue", Arial, var(--font-sans)',
  vertical: "var(--font-serif-ja)",
  serif: "var(--font-serif-ko)",
};

export function BookCover({ title, author, language, form, className = "w-24", showAuthor = true }: Props) {
  const d = coverDesign({ title, author, language, form });
  return (
    <div
      className={`relative aspect-[2/3] shrink-0 overflow-hidden rounded-md shadow-[0_10px_24px_rgba(17,17,17,0.14)] ring-1 ring-black/5 dark:ring-white/15 ${className}`}
      style={{ background: d.bg, color: d.fg, containerType: "inline-size" }}
      aria-hidden
    >
      {d.shape === "sun" && (
        <div className="absolute aspect-square w-[62%] rounded-full" style={{ right: "-18%", bottom: "16%", background: d.accent }} />
      )}
      {d.shape === "bar" && <div className="absolute inset-x-0 h-[6%]" style={{ bottom: "17%", background: d.accent }} />}
      {d.stars.map((s, i) => (
        <i
          key={i}
          className="absolute aspect-square w-[4%] rounded-full"
          style={{ left: `${s.x}%`, top: `${s.y}%`, background: d.accent, boxShadow: `0 0 6px ${d.accent}` }}
        />
      ))}
      <div
        className="absolute"
        style={
          d.layout === "vertical"
            ? { right: "12%", top: "6%", writingMode: "vertical-rl", font: `800 ${d.fontSize}cqw/1 ${FONT.vertical}` }
            : {
                left: "7%",
                right: "5%",
                top: "7%",
                font: d.layout === "stack" ? `900 ${d.fontSize}cqw/0.88 ${FONT.stack}` : `800 ${d.fontSize}cqw/1.15 ${FONT.serif}`,
                letterSpacing: d.layout === "stack" ? "-0.04em" : "-0.02em",
              }
        }
      >
        {d.lines.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
      {showAuthor && (
        <div
          className="absolute bottom-[6%] left-[8%] right-[8%] truncate"
          style={{
            font: `600 6.5cqw/1.2 ${language === "en" ? "var(--font-sans)" : language === "ja" ? FONT.vertical : FONT.serif}`,
            letterSpacing: language === "en" ? "0.04em" : undefined,
            textTransform: language === "en" ? "uppercase" : undefined,
            color: d.layout === "serif" ? d.accent : d.fg,
            opacity: 0.85,
          }}
        >
          {author}
        </div>
      )}
    </div>
  );
}
