// pnpm eval:sentences 15877 --sample 50 --seed 1 --models qwen3:30b,qwen3:14b
// 무작위 문장을 ① 라이브러리만 ② 모델별 하이브리드로 나눠 data/eval/<번호>-<날짜>.md 체크리스트로 쓴다.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { bookConfig } from "../src/lib/gutenberg/books";
import { parseGutenbergHtml } from "../src/lib/gutenberg/parse";
import { createOllamaChecker, segmentParagraph, type BoundaryChange } from "../src/lib/segment";

type Args = { id: string; sample: number; seed: number; models: string[] };

export function parseArgs(argv: string[]): Args {
  if (argv.length < 1) {
    throw new Error('usage: pnpm eval:sentences <gutenberg id> [--sample 50] [--seed 1] [--models qwen3:30b,qwen3:14b]');
  }

  const id = argv[0];
  let sample = 50;
  let seed = 1;
  let models = ['qwen3:30b'];

  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--sample' && i + 1 < argv.length) {
      sample = parseInt(argv[i + 1], 10);
      i++;
    } else if (argv[i] === '--seed' && i + 1 < argv.length) {
      seed = parseInt(argv[i + 1], 10);
      i++;
    } else if (argv[i] === '--models' && i + 1 < argv.length) {
      models = argv[i + 1].split(',');
      i++;
    }
  }

  return { id, sample, seed, models };
}

/** mulberry32: 같은 seed면 항상 같은 수열 */
export function seededRandom(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const id = args.id;
  const html = readFileSync('data/raw/' + id + '.html', 'utf8');
  const book = parseGutenbergHtml(html, bookConfig(id));
  const paragraphs = book.chapters.flatMap((c) => c.paragraphs.map((p) => p.text));

  // Library run
  const libSentences: { para: number; text: string }[] = [];
  for (let i = 0; i < paragraphs.length; i++) {
    const text = paragraphs[i];
    const result = await segmentParagraph(text);
    for (const sentence of result.sentences) {
      libSentences.push({ para: i, text: sentence });
    }
  }

  // Model runs
  const modelResults: Record<string, {
    sentencesByPara: string[][];
    changes: (BoundaryChange & { para: number })[];
    warnings: string[];
    seconds: number;
  }> = {};

  for (const model of args.models) {
    const llm = createOllamaChecker({ model });
    const start = Date.now();
    const sentencesByPara: string[][] = [];
    const changes: (BoundaryChange & { para: number })[] = [];
    const warnings: string[] = [];

    for (let i = 0; i < paragraphs.length; i++) {
      if (i % 50 === 0) {
        console.log(model + ' ' + i + '/' + paragraphs.length);
      }
      
      const text = paragraphs[i];
      const result = await segmentParagraph(text, { llm });
      sentencesByPara.push(result.sentences);
      
      // Collect only LLM changes with para number
      for (const change of result.changes) {
        if (change.source === 'llm') {
          changes.push({ ...change, para: i });
        }
      }
      
      warnings.push(...result.warnings);
    }

    const seconds = (Date.now() - start) / 1000;
    modelResults[model] = { sentencesByPara, changes, warnings, seconds };
  }

  // Sample
  const rand = seededRandom(args.seed);
  const pickedIndexes: number[] = [];
  const usedIndexes = new Set<number>();
  
  while (pickedIndexes.length < args.sample && usedIndexes.size < libSentences.length) {
    const idx = Math.floor(rand() * libSentences.length);
    if (!usedIndexes.has(idx)) {
      usedIndexes.add(idx);
      pickedIndexes.push(idx);
    }
  }
  
  pickedIndexes.sort((a, b) => a - b);

  // Write markdown
  const dateStr = new Date().toISOString().split('T')[0];
  const filename = `data/eval/${id}-${dateStr}.md`;
  mkdirSync('data/eval', { recursive: true });
  
  let content = `# Sentence eval: ${book.title} (#${id})\n\n> Check a box when the split is WRONG.\n\n`;
  content += `Date: ${dateStr}\n`;
  content += `Sample size: ${args.sample}, Seed: ${args.seed}\n`;
  content += `Models: ${args.models.join(', ')}\n\n`;

  // Models table
  content += '## Models\n\n';
  content += '| model | sentences | LLM added | LLM removed | kept (disagree/error) | warnings | seconds |\n';
  content += '|-------|-----------|-----------|-------------|----------------------|----------|---------|\n';
  
  // Library only row
  content += `| library only | ${libSentences.length} | - | - | - | - | - |\n`;
  
  // Model rows
  for (const model of args.models) {
    const result = modelResults[model];
    const changes = result.changes;
    
    const added = changes.filter(c => c.action === 'added').length;
    const removed = changes.filter(c => c.action === 'removed').length;
    const kept = changes.filter(c => c.action === 'kept').length;
    
    content += `| ${model} | ${result.sentencesByPara.flat().length} | ${added} | ${removed} | ${kept} | ${result.warnings.length} | ${result.seconds.toFixed(1)} |\n`;
  }
  
  content += '\n';
  
  // Sample
  content += '## Sample\n\n';
  
  for (let k = 0; k < pickedIndexes.length; k++) {
    const idx = pickedIndexes[k];
    const { para, text } = libSentences[idx];
    const n = k + 1;
    
    content += `### ${n}. paragraph ${para + 1}\n`;
    content += `- [ ] library: ${text}\n`;
    
    for (const model of args.models) {
      const result = modelResults[model];
      const hybridSentences = result.sentencesByPara[para] || [];
      
      // Find overlapping sentences
      const overlaps: string[] = [];
      for (const h of hybridSentences) {
        if (h.includes(text) || text.includes(h)) {
          overlaps.push(h);
        }
      }
      
      if (overlaps.length === 1 && overlaps[0] === text) {
        content += `- [ ] ${model}: same\n`;
      } else if (overlaps.length > 0) {
        content += `- [ ] ${model}: ${overlaps.join(' ⟂ ')}\n`;
      } else {
        content += `- [ ] ${model}: no overlap\n`;
      }
    }
    
    content += '\n';
  }
  
  // LLM changes
  content += '## LLM changes\n\n';
  
  for (const model of args.models) {
    const result = modelResults[model];
    const changes = result.changes;
    
    content += `### ${model}\n\n`;
    
    for (const change of changes) {
      const action = change.action;
      const reason = change.reason;
      const context = change.context;
      
      content += `- [ ] ${action} (${reason}) \`${context}\`\n`;
    }
    
    content += '\n';
  }
  
  writeFileSync(filename, content);
  console.log('Output written to:', filename);
}

if (process.argv[1]?.endsWith("eval-sentences.ts")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
