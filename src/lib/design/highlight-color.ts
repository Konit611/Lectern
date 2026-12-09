// 하이라이트 색: 한 가지를 설정에서 골라 둔다 (기기별, localStorage). 모든 화면은 CSS 변수 --hl을 쓴다
export const HIGHLIGHT_COLORS = {
  yellow: { label: "노랑", value: "#ffc72c" },
  green: { label: "초록", value: "#6fd66f" },
  sky: { label: "하늘", value: "#5cc4f0" },
  pink: { label: "분홍", value: "#ff8fb3" },
  purple: { label: "보라", value: "#b59cff" },
} as const;
export type HighlightColor = keyof typeof HIGHLIGHT_COLORS;
export const HIGHLIGHT_COLOR_KEYS = Object.keys(HIGHLIGHT_COLORS) as HighlightColor[];
export const HIGHLIGHT_COLOR_PREF = "lectern.hlColor";

/** 첫 화면을 그리기 전에 저장된 색을 --hl에 넣는다 (layout의 <script>) */
export const HIGHLIGHT_COLOR_SCRIPT = `try{var c=${JSON.stringify(
  Object.fromEntries(Object.entries(HIGHLIGHT_COLORS).map(([k, v]) => [k, v.value])),
)}[localStorage.getItem(${JSON.stringify(HIGHLIGHT_COLOR_PREF)})];if(c)document.documentElement.style.setProperty("--hl",c)}catch(e){}`;

export function applyHighlightColor(key: HighlightColor) {
  document.documentElement.style.setProperty("--hl", HIGHLIGHT_COLORS[key].value);
}
