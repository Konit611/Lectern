// 3단계: LLM에게 물어볼 의심 위치 고르기. 순수 함수.
import type { Candidate } from "./types";

/** 마침표로 끝나는 약어. 소문자로 비교한다 */
export const ABBREVIATIONS = ["mr.", "mrs.", "dr.", "st.", "m.", "a.d.", "b.c.", "i.e.", "e.g.", "viz.", "cf.", "ch.", "ol."];
// "no."는 넣지 않는다: Meditations에서 "No."는 늘 진짜 짧은 문장이다 ("…clapping of hands? No. Neither…")

/** 거의 항상 이름 앞에 오는 칭호. "missed" 후보로는 묻지 않는다 */
export const TITLES = ["mr.", "mrs.", "dr.", "st."];

export const SHORT_SENTENCE_WORDS = 3;
export const LONG_SENTENCE_WORDS = 80;

export function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

/** 문자열의 마지막 단어(공백 기준)가 약어인가: ABBREVIATIONS(대소문자 무시) 또는 대문자 한 글자 + 마침표 (`L.`) */
export function endsWithAbbreviation(s: string): boolean {
  const trimmed = s.trim();
  if (trimmed === "") return false;
  
  const words = trimmed.split(/\s+/);
  const lastWord = words[words.length - 1];
  
  // Strip leading non-letter characters
  const cleanWord = lastWord.replace(/^[^A-Za-z]+/, '');
  
  // Check if it's an abbreviation (case insensitive)
  if (ABBREVIATIONS.includes(cleanWord.toLowerCase())) {
    return true;
  }
  
  // Check if it's a single capital letter followed by a dot
  return /^[A-Z]\.$/.test(cleanWord);
}

export function findCandidates(text: string, cuts: number[]): { candidates: Candidate[]; longSentencesSkipped: number } {
  const candidates: Candidate[] = [];
  let longSentencesSkipped = 0;
  
  // Build sentence spans
  const starts = [0, ...cuts];
  const spans = starts.map((start, i) => ({
    start,
    end: starts[i + 1] ?? text.length
  }));
  
  // A) Process existing cuts
  for (let i = 1; i < spans.length; i++) {
    const prevSpan = spans[i - 1];
    const nextSpan = spans[i];
    
    const prevSentence = text.slice(prevSpan.start, prevSpan.end).trim();
    const nextSentence = text.slice(nextSpan.start, nextSpan.end).trim();
    
    if (prevSentence === "" || nextSentence === "") continue;
    
    let reason: string | null = null;
    
    // Check for abbreviation
    if (endsWithAbbreviation(prevSentence)) {
      reason = "abbrev";
    }
    // Check for lowercase next
    else if (/^[a-z0-9]/.test(nextSentence)) {
      reason = "lowercase-next";
    }
    // Check for unbalanced quotes/parentheses
    else {
      const quoteCount = (prevSentence.match(/"/g) || []).length;
      const parenCount = (prevSentence.match(/\(/g) || []).length;
      const closeParenCount = (prevSentence.match(/\)/g) || []).length;
      
      if (quoteCount % 2 === 1 || parenCount > closeParenCount) {
        reason = "unbalanced";
      }
    }
    
    // If we found a reason, check if it's valid
    if (reason !== null) {
      const prevWordCount = wordCount(prevSentence);
      const nextWordCount = wordCount(nextSentence);
      
      // Only flag as candidate if not a short sentence unless it's an abbreviation
      if (reason === "abbrev" || prevWordCount > SHORT_SENTENCE_WORDS && nextWordCount > SHORT_SENTENCE_WORDS) {
        candidates.push({
          offset: cuts[i - 1],
          kind: "cut",
          reason
        });
      }
    }
  }
  
  // B) Find missed boundaries
  for (const span of spans) {
    const raw = text.slice(span.start, span.end);
    const sentence = raw.trim();
    
    if (wordCount(sentence) >= LONG_SENTENCE_WORDS) {
      longSentencesSkipped++;
      continue;
    }
    
    // Scan for potential missed boundaries
    const regex = /(\S+\.)(\s+)(?=[A-Z])/g;
    let match;
    
    while ((match = regex.exec(raw)) !== null) {
      const token = match[1];
      const offsetInSentence = match.index + match[1].length + match[2].length;
      
      // Skip if this position is already a cut
      if (cuts.includes(span.start + offsetInSentence)) {
        continue;
      }
      
      // Check if the token ends with an abbreviation
      if (endsWithAbbreviation(token)) {
        const cleanToken = token.replace(/^[^A-Za-z]+/, '').toLowerCase();
        
        // Skip if it's a title
        if (!TITLES.includes(cleanToken)) {
          candidates.push({
            offset: span.start + offsetInSentence,
            kind: "missed",
            reason: "missed-after-abbrev"
          });
        }
      }
    }
  }
  
  // Sort candidates by offset
  candidates.sort((a, b) => a.offset - b.offset);
  
  return { candidates, longSentencesSkipped };
}
