// S8: 책 표지 자동 생성 (이미지 없이 글자·색·도형). 순수 함수: 같은 책이면 항상 같은 표지.

export type CoverLayout = "stack" | "vertical" | "serif";
export type CoverShape = "sun" | "bar" | "stars" | "none";

export type CoverDesign = {
  bg: string;
  fg: string;
  accent: string;
  layout: CoverLayout;
  /** 표지에 쓸 제목 줄 (stack은 대문자) */
  lines: string[];
  /** 글자 크기: 표지 너비에 대한 % (CSS cqw) */
  fontSize: number;
  shape: CoverShape;
  /** shape === "stars"일 때 별 위치 (표지 안 %), 그 밖에는 [] */
  stars: { x: number; y: number }[];
};

/** 흰 바탕 + 검정 + 노랑 계열에 어울리는 배경·글자·강조 색 */
export const PALETTES: { bg: string; fg: string; accent: string }[] = [
  { bg: "#171717", fg: "#FFC72C", accent: "#FFC72C" },
  { bg: "#E8432F", fg: "#111111", accent: "#111111" },
  { bg: "#1D2A5C", fg: "#FFFFFF", accent: "#FFC72C" },
  { bg: "#F2E8D5", fg: "#1D1D1D", accent: "#E8432F" },
  { bg: "#2F6B4F", fg: "#F6F1E7", accent: "#FFC72C" },
  { bg: "#FFC72C", fg: "#111111", accent: "#111111" },
  { bg: "#5B3A8C", fg: "#FFFFFF", accent: "#FFC72C" },
  { bg: "#0E6E8C", fg: "#FFFFFF", accent: "#FFD6A5" },
];

/** FNV-1a 32비트 (부호 없는 정수) */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * - h = hash32(title + "\u0000" + author)
 * - 색: PALETTES[h % PALETTES.length]
 * - layout: language "ja" → "vertical", language "ko" 또는 form "verse" → "serif", 그 밖 → "stack"
 * - lines:
 *   - stack: 제목을 대문자로, 공백으로 단어를 나눈다. 8글자 이상 단어는 4글자씩 자른다 (MEDITATIONS → MEDI, TATI, ONS).
 *     줄이 5개를 넘으면 앞 5줄만 남기고 5번째 줄 끝에 "…"를 붙인다 (제목 전체는 카드 글자로 보인다)
 *   - vertical: [제목 그대로]
 *   - serif: 공백으로 단어를 나누고, 앞에서부터 이어 붙이되 한 줄 글자 수(공백 제외)가 4를 넘지 않게 (하늘과 / 바람과 / 별과 시).
 *     한 단어가 4보다 길면 그 단어만 한 줄
 * - fontSize (소수 첫째 자리 반올림):
 *   - stack: longest = 가장 긴 줄 글자 수, min(26, 92 / (longest * 0.62))
 *   - vertical: min(30, 110 / 제목 글자 수)
 *   - serif: min(17, 86 / longest)
 * - shape: form "verse" → "stars", vertical → "bar", stack → (h의 비트 3이 1이면 "bar" 아니면 "sun"), serif(시가 아닌 것) → "sun"
 * - stars: shape가 stars면 3 + (h % 3)개. i번째 별: x = 15 + ((h >>> (i * 5)) % 71), y = 50 + ((h >>> (i * 5 + 2)) % 36). 아니면 []
 */
export function coverDesign(book: { title: string; author: string; language: string; form: string }): CoverDesign {
  const h = hash32(book.title + "\u0000" + book.author);
  const palette = PALETTES[h % PALETTES.length];
  
  let layout: CoverLayout;
  if (book.language === "ja") {
    layout = "vertical";
  } else if (book.language === "ko" || book.form === "verse") {
    layout = "serif";
  } else {
    layout = "stack";
  }
  
  let lines: string[];
  let fontSize: number;
  
  if (layout === "stack") {
    // Split title into words, convert to uppercase, and split long words
    const words = book.title.toUpperCase().split(/\s+/).filter(Boolean);
    const splitWords: string[] = [];
    
    for (const word of words) {
      if (word.length >= 8) {
        // Split long words into chunks of 4 characters
        for (let i = 0; i < word.length; i += 4) {
          splitWords.push(word.slice(i, i + 4));
        }
      } else {
        splitWords.push(word);
      }
    }
    
    lines = splitWords;
    
    // Limit to 5 lines
    if (lines.length > 5) {
      lines = lines.slice(0, 5);
      lines[4] = lines[4] + "…";
    }
    
    const longest = Math.max(...lines.map((l) => l.length));
    fontSize = Math.round((Math.min(26, 92 / (longest * 0.62)) * 10)) / 10;
  } else if (layout === "vertical") {
    lines = [book.title];
    fontSize = Math.round((Math.min(30, 110 / book.title.length) * 10)) / 10;
  } else { // serif
    const words = book.title.split(/\s+/).filter(Boolean);
    const result: string[] = [];
    let currentLine = "";
    
    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      // If adding the word would make the line longer than 4 characters (excluding spaces)
      if (currentLine && candidate.replace(/\s/g, '').length > 4) {
        result.push(currentLine);
        currentLine = word;
      } else {
        currentLine = candidate;
      }
    }
    
    // Add the last line
    if (currentLine) {
      result.push(currentLine);
    }
    
    lines = result;
    
    const longest = Math.max(...lines.map((l) => l.length));
    fontSize = Math.round((Math.min(17, 86 / longest) * 10)) / 10;
  }
  
  let shape: CoverShape;
  if (book.form === "verse") {
    shape = "stars";
  } else if (layout === "vertical") {
    shape = "bar";
  } else if (layout === "stack") {
    shape = ((h >>> 3) & 1) === 1 ? "bar" : "sun";
  } else {
    shape = "sun";
  }
  
  let stars: { x: number; y: number }[] = [];
  if (shape === "stars") {
    const n = 3 + (h % 3);
    stars = [];
    for (let i = 0; i < n; i++) {
      const x = 15 + ((h >>> (i * 5)) % 71);
      const y = 50 + ((h >>> (i * 5 + 2)) % 36);
      stars.push({ x, y });
    }
  }
  
  return {
    bg: palette.bg,
    fg: palette.fg,
    accent: palette.accent,
    layout,
    lines,
    fontSize,
    shape,
    stars
  };
}
