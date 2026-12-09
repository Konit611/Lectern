// 하이라이트 색: 한 가지를 설정에서 골라 둔다. DB에 저장해 모든 기기에서 같다.
// 화면은 CSS 변수 --hl을 쓰고, 그 값은 각 화면의 바깥 요소 style로 넣는다
import type { CSSProperties } from "react";

export const HIGHLIGHT_COLORS = {
  yellow: { label: "노랑", value: "#ffc72c" },
  green: { label: "초록", value: "#6fd66f" },
  sky: { label: "하늘", value: "#5cc4f0" },
  pink: { label: "분홍", value: "#ff8fb3" },
  purple: { label: "보라", value: "#b59cff" },
} as const;
export type HighlightColor = keyof typeof HIGHLIGHT_COLORS;
export const HIGHLIGHT_COLOR_KEYS = Object.keys(HIGHLIGHT_COLORS) as HighlightColor[];
export const DEFAULT_HIGHLIGHT_COLOR: HighlightColor = "yellow";

export function isHighlightColor(v: unknown): v is HighlightColor {
  return typeof v === "string" && Object.hasOwn(HIGHLIGHT_COLORS, v);
}

/** 바깥 요소에 넣을 style: 안쪽의 .hl, border-hl이 이 색을 쓴다 */
export function hlStyle(c: HighlightColor): CSSProperties {
  return { "--hl": HIGHLIGHT_COLORS[c].value } as CSSProperties;
}
