// Compute grapheme (letter + digraph) frequencies over the clean single-word
// headwords. Shona Scrabble needs digraphs treated as single letters, so this
// inventory is the basis for the tile distribution.
//
// The grapheme set follows standard Shona orthography; the dictionary's own
// consonant/vowel tables (front matter) cover the core set. Digraphs that
// never occur in the corpus are simply left at zero.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CSV = process.env.CSV || path.join(
  __dirname, '..', '..', 'Dictionary', 'Processed', 'shona_dictionary_entries.csv',
);
const OUT = path.join(__dirname, '..', 'data', 'scrabble_letters.json');

const GRAPHEMES = [
  'a', 'b', 'bh', 'ch', 'd', 'dh', 'dz', 'e', 'f', 'g', 'h', 'i', 'j', 'k',
  'm', 'mh', 'n', "n'", 'nh', 'ny', 'o', 'p', 'r', 's', 'sh', 't', 'ts',
  'tsv', 'ty', 'u', 'v', 'vh', 'w', 'y', 'z', 'zh', 'zv',
].sort((x, y) => y.length - x.length); // longest first for greedy matching

function tokenize(word) {
  const out = [];
  let i = 0;
  while (i < word.length) {
    let matched = null;
    for (const g of GRAPHEMES) {
      if (word.startsWith(g, i)) { matched = g; break; }
    }
    if (!matched) matched = word[i]; // unknown glyph falls back to one char
    out.push(matched);
    i += matched.length;
  }
  return out;
}

function main() {
  const raw = fs.readFileSync(CSV, 'utf8').replace(/^\uFEFF/, '');
  const records = parse(raw, { columns: true, skip_empty_lines: true, relax_column_count: true });

  const counts = Object.fromEntries(GRAPHEMES.map((g) => [g, 0]));
  const wordLengths = {};
  let words = 0;
  let graphemes = 0;

  for (const r of records) {
    const rawHeadword = (r.headword || '').trim();
    let s = rawHeadword.split('[')[0];
    s = s.replace(/[«»\u201c\u201d"(){}|*+=_~@#$%^&]/g, '');
    s = s.replace(/^\s*-\s*/, '').trim().toLowerCase();
    if (!s || /\s/.test(s)) continue; // single words only

    const toks = tokenize(s);
    if (toks.some((t) => !(t in counts))) continue; // ignore unknown-glyph words
    words += 1;
    graphemes += toks.length;
    wordLengths[toks.length] = (wordLengths[toks.length] || 0) + 1;
    for (const t of toks) counts[t] += 1;
  }

  const letters = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([letter, count]) => ({
      letter,
      count,
      frequency: +(count / graphemes).toFixed(6),
    }));

  console.log(`single words analyzed: ${words}`);
  console.log(`total graphemes:       ${graphemes}`);
  console.log('');
  console.log('letter  count   freq%');
  for (const l of letters) {
    console.log(`${l.letter.padEnd(6)} ${String(l.count).padStart(7)} ${(l.frequency * 100).toFixed(2)}%`);
  }
  console.log('');
  console.log('word-length distribution:', wordLengths);

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ words, graphemes, letters, wordLengths }, null, 2));
  console.log(`\nwrote ${OUT}`);
}

main();
