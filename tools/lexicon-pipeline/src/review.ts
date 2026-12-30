#!/usr/bin/env node
// Stage 1 review list: build a curator review CSV of candidate headwords.
// Scope: clear-licence corpus forms seen in 2 or more clear sources.
// Filters: obvious proper nouns (case evidence), English leaks and non-Shona
// spelling. Splits candidates by Kaikki gloss status.
// Run: node tools/lexicon-pipeline/src/review.ts
//      node tools/lexicon-pipeline/src/review.ts --raw <dir> --out <dir>

import fs from 'node:fs';
import path from 'node:path';
import { cleanPiece, type CleanWord, type RejectReason } from './clean.ts';
import {
  CORPUS_SPECS,
  listRawFiles,
  findNamed,
  findMatching,
  iterateLines,
  auditKaikki,
} from './audit.ts';

const PIPELINE_DIR = path.resolve(import.meta.dirname, '..');

function argValue(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const hit = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return hit ? path.resolve(hit.slice(prefix.length)) : fallback;
}

const RAW_DIR = argValue('raw', path.join(PIPELINE_DIR, 'data/raw'));
const OUT_DIR = argValue('out', path.join(PIPELINE_DIR, 'output'));

const TOKEN_RE = /[A-Za-z'\u2019\u0060]+/g;

// Common English words that leak into Shona web and interface text.
// These are not Shona headwords. Function words are already removed in clean.ts.
export const ENGLISH_LEAKS: ReadonlySet<string> = new Set([
  'free', 'data', 'media', 'video', 'audio', 'radio', 'photo', 'logo', 'menu',
  'status', 'online', 'offline', 'website', 'web', 'email', 'internet',
  'facebook', 'google', 'whatsapp', 'twitter', 'youtube', 'instagram', 'tiktok',
  'android', 'apple', 'windows', 'microsoft', 'download', 'upload', 'login',
  'logout', 'password', 'account', 'profile', 'settings', 'search', 'page',
  'pages', 'home', 'news', 'sport', 'sports', 'music', 'movie', 'movies',
  'game', 'games', 'shop', 'store', 'price', 'sale', 'click', 'link', 'share',
  'follow', 'like', 'comment', 'post', 'blog', 'forum', 'chat', 'help', 'info',
  'information', 'contact', 'support', 'service', 'services', 'privacy',
  'policy', 'terms', 'cookies', 'error', 'loading', 'view', 'open', 'close',
  'read', 'sign', 'register', 'submit', 'send', 'message', 'subject',
  'category', 'name', 'file', 'image', 'text', 'word', 'words', 'language',
  'english', 'version', 'update', 'install', 'phone', 'mobile', 'computer',
  'laptop', 'address', 'city', 'town', 'country', 'world', 'africa', 'african',
  'international', 'national', 'university', 'school', 'college', 'hospital',
  'bank', 'company', 'group', 'limited', 'ltd', 'inc', 'http', 'https', 'www',
  'com', 'org', 'net', 'za', 'zw', 'uk', 'usa', 'ok', 'yes', 'hello',
  'welcome', 'please', 'thanks', 'thank', 'sorry', 'good', 'bad', 'new', 'old',
  'big', 'small', 'high', 'low', 'best', 'top', 'first', 'last', 'next',
  'previous', 'back', 'edit', 'delete', 'remove', 'save', 'cancel', 'apply',
  'reset', 'select', 'choose', 'option', 'options', 'list', 'table', 'title',
  'author', 'date', 'time', 'year', 'month', 'day', 'week', 'today',
  'yesterday', 'tomorrow', 'morning', 'evening', 'night', 'money', 'paid',
  'pay', 'buy', 'sell', 'order', 'cart', 'checkout', 'delivery', 'shipping',
  'product', 'products', 'brand', 'size', 'color', 'colour', 'black', 'white',
  'red', 'blue', 'green', 'yellow', 'one', 'two', 'three', 'four', 'five',
  'six', 'seven', 'eight', 'nine', 'ten', 'years', 'raw', 'machine', 'south',
  'north', 'east', 'west', 'watch', 'buy', 'may', 'white', 'start', 'day',
  'days', 'high', 'miss', 'june', 'july', 'august', 'september', 'october',
  'november', 'december', 'january', 'february', 'march', 'april', 'monday',
  'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'chinese',
  'japanese', 'indian', 'indians', 'british', 'american', 'european',
  'australian', 'african', 'road', 'tags', 'hot', 'state', 'power',
  'previous', 'system', 'jobs', 'deposit', 'grinding', 'network', 'mining',
  'match', 'management', 'resort', 'trip', 'travel', 'hotel', 'restaurant',
  'food', 'menu', 'review', 'reviews', 'rating', 'book', 'booking', 'ticket',
  'tickets', 'flight', 'train', 'bus', 'car', 'cars', 'bike', 'bicycle',
  'house', 'houses', 'land', 'plot', 'plots', 'rent', 'loan', 'loans',
  'insurance', 'health', 'doctor', 'doctors', 'medicine', 'clinic', 'dentist',
  'law', 'lawyer', 'court', 'police', 'crime', 'death', 'died', 'birth',
  'marriage', 'wedding', 'party', 'event', 'events', 'festival', 'music',
  'song', 'songs', 'dance', 'art', 'design', 'style', 'fashion', 'beauty',
  'hair', 'skin', 'body', 'food', 'drink', 'water', 'beer', 'wine', 'tea',
  'coffee', 'milk', 'bread', 'sugar', 'salt', 'oil', 'rice', 'meat', 'fish',
  'chicken', 'fruit', 'vegetable', 'vegetables', 'breakfast', 'lunch', 'dinner',
  'recipe', 'cook', 'kitchen', 'clean', 'cleaning', 'repair', 'service',
  'services', 'company', 'companies', 'business', 'market', 'trade', 'export',
  'import', 'tax', 'taxes', 'budget', 'finance', 'financial', 'investment',
  'capital', 'profit', 'loss', 'credit', 'debit', 'card', 'cards', 'cash',
  'payment', 'payments', 'transfer', 'balance', 'amount', 'total', 'discount',
  'offer', 'offers', 'deal', 'deals', 'cheap', 'expensive', 'quality', 'brand',
  'brands', 'model', 'models', 'series', 'edition', 'limited', 'official',
  'channel', 'subscribe', 'subscriber', 'subscribers', 'views', 'video',
  'videos', 'channel', 'playlist', 'upload', 'download', 'install', 'app',
  'apps', 'software', 'hardware', 'device', 'devices', 'mobile', 'smartphone',
  'laptop', 'computer', 'screen', 'display', 'camera', 'battery', 'charger',
  'internet', 'wifi', 'network', 'server', 'cloud', 'security', 'privacy',
  'password', 'account', 'accounts', 'login', 'signup', 'register', 'profile',
  'message', 'messages', 'inbox', 'mail', 'email', 'contact', 'contacts',
  'address', 'location', 'map', 'directions', 'nearby', 'distance', 'area',
  'region', 'zone', 'district', 'province', 'city', 'town', 'village',
  'street', 'avenue', 'building', 'office', 'offices', 'room', 'rooms',
  'floor', 'wall', 'door', 'window', 'roof', 'garden', 'farm', 'farming',
  'agriculture', 'crop', 'crops', 'seed', 'seeds', 'fertilizer', 'harvest',
  'weather', 'rain', 'rainfall', 'temperature', 'climate', 'season', 'seasons',
  'summer', 'winter', 'spring', 'autumn', 'sun', 'moon', 'star', 'stars',
  'sky', 'earth', 'world', 'planet', 'space', 'science', 'technology',
  'education', 'student', 'students', 'teacher', 'teachers', 'school', 'class',
  'lesson', 'course', 'course', 'exam', 'exams', 'result', 'results', 'grade',
  'degree', 'diploma', 'certificate', 'training', 'workshop', 'seminar',
  'conference', 'meeting', 'project', 'projects', 'programme', 'program',
  'committee', 'board', 'member', 'members', 'team', 'team', 'staff',
  'manager', 'director', 'president', 'minister', 'government', 'council',
  'parliament', 'election', 'elections', 'vote', 'votes', 'policy',
  'development', 'community', 'society', 'public', 'private', 'local',
  'global', 'international', 'national', 'regional', 'central', 'main',
  'major', 'minor', 'special', 'general', 'common', 'normal', 'standard',
  'premium', 'basic', 'simple', 'easy', 'difficult', 'important', 'available',
  'available', 'required', 'optional', 'included', 'excluded', 'additional',
  'extra', 'bonus', 'gift', 'gifts', 'prize', 'prizes', 'win', 'winner',
  'winners', 'lose', 'lost', 'score', 'scores', 'goal', 'goals', 'player',
  'players', 'club', 'clubs', 'league', 'cup', 'championship', 'tournament',
  'fixture', 'fixtures', 'result', 'results', 'table', 'ranking', 'stats',
  'statistics', 'analysis', 'report', 'reports', 'article', 'articles',
  'story', 'stories', 'blog', 'blogs', 'forum', 'forums', 'comment',
  'comments', 'reply', 'replies', 'share', 'follow', 'like', 'likes',
  'subscribe', 'online', 'website', 'website', 'homepage', 'home', 'page',
  'pages', 'site', 'sites', 'portal', 'link', 'links', 'click', 'here',
  'search', 'find', 'filter', 'sort', 'show', 'hide', 'more', 'less', 'all',
  'none', 'other', 'others', 'new', 'old', 'latest', 'recent', 'popular',
  'trending', 'featured', 'recommended', 'related', 'similar', 'compare',
  'price', 'prices', 'cost', 'costs', 'free', 'paid', 'sale', 'discount',
  'cart', 'checkout', 'order', 'orders', 'delivery', 'shipping', 'return',
  'returns', 'refund', 'warranty', 'guarantee', 'support', 'help', 'faq',
  'terms', 'conditions', 'privacy', 'cookie', 'cookies', 'error', 'warning',
  'success', 'failed', 'loading', 'processing', 'pending', 'approved',
  'declined', 'cancelled', 'confirmed', 'active', 'inactive', 'enabled',
  'disabled', 'open', 'closed', 'start', 'stop', 'pause', 'play', 'next',
  'previous', 'back', 'forward', 'first', 'last', 'top', 'bottom', 'left',
  'right', 'up', 'down', 'inside', 'outside', 'above', 'below', 'between',
  'around', 'through', 'across', 'along', 'towards', 'against', 'without',
  'within', 'during', 'before', 'after', 'until', 'since', 'while', 'because',
  'although', 'however', 'therefore', 'otherwise', 'instead', 'besides',
  'maybe', 'perhaps', 'probably', 'possibly', 'certainly', 'definitely',
  'really', 'actually', 'usually', 'often', 'sometimes', 'never', 'always',
  'already', 'still', 'yet', 'soon', 'now', 'then', 'today', 'tomorrow',
  'yesterday', 'morning', 'afternoon', 'evening', 'night', 'week', 'month',
  'year', 'hour', 'minute', 'second', 'seconds', 'minutes', 'hours', 'time',
  'date', 'calendar', 'schedule', 'event', 'events', 'meeting', 'reminder',
  'notification', 'notifications', 'alert', 'alerts', 'update', 'updates',
  'version', 'release', 'beta', 'alpha', 'demo', 'sample', 'example',
  'examples', 'test', 'tests', 'testing', 'trial', 'free', 'premium', 'pro',
  'plus', 'basic', 'standard', 'advanced', 'professional', 'enterprise',
  'business', 'personal', 'family', 'children', 'child', 'kid', 'kids',
  'man', 'men', 'woman', 'women', 'boy', 'boys', 'girl', 'girls', 'people',
  'person', 'persons', 'human', 'humans', 'god', 'gods', 'lord', 'sir',
  'madam', 'mr', 'mrs', 'ms', 'dr', 'prof', 'jr', 'sr',
]);

// ---------------------------------------------------------------- scan

interface LocalEntry {
  display: string;
  count: number;
  lower: number; // lowercase occurrences (not at any cap)
  upperMid: number; // capitalized occurrences not at a sentence start
}

interface GlobalEntry {
  display: string;
  count: number;
  lower: number;
  upperMid: number;
  nonWebLower: number; // casing evidence from non-web sources only
  nonWebUpperMid: number;
  sources: Set<string>;
}

type CleanCacheValue = CleanWord | RejectReason;

/** Count words in one block of text, keeping case evidence for names. */
function scanText(
  bag: Map<string, LocalEntry>,
  cache: Map<string, CleanCacheValue>,
  text: string,
): void {
  if (cache.size > 300_000) cache.clear();
  let prevEnd = -1;
  for (const match of text.matchAll(TOKEN_RE)) {
    const raw = match[0];
    const start = match.index ?? 0;
    const end = start + raw.length;
    const gap = prevEnd < 0 ? '' : text.slice(prevEnd, start);
    // Mid-sentence only when the gap is plain spaces. Any punctuation or newline
    // (sentence end, direct speech after a comma or colon, quotes, headings)
    // means the capital does not prove the word is a name.
    const sentenceStart = prevEnd < 0 || !/^[ \t]*$/.test(gap);
    prevEnd = end;

    const lower = raw.toLowerCase();
    let hit = cache.get(lower);
    if (hit === undefined) {
      const res = cleanPiece(lower, { rejectUppercase: false, rejectStopwords: true });
      hit = res.ok ? res.word : res.reason;
      cache.set(lower, hit);
    }
    if (typeof hit === 'string') continue;

    let entry = bag.get(hit.key);
    if (!entry) {
      entry = { display: hit.display, count: 0, lower: 0, upperMid: 0 };
      bag.set(hit.key, entry);
    }
    entry.count += 1;
    const hasUpper = /\p{Lu}/u.test(raw);
    if (!hasUpper) entry.lower += 1;
    else if (!sentenceStart) entry.upperMid += 1;
  }
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const allFiles = listRawFiles();

  const kaikki = auditKaikki(allFiles);
  const kaikkiWords = kaikki.words;
  const global = new Map<string, GlobalEntry>();
  const perSourceCounts = new Map<string, number>();

  for (const spec of CORPUS_SPECS) {
    if (spec.licenceStatus !== 'clear') continue;
    const files: string[] = [];
    const named = findNamed(allFiles, spec.files);
    if (named) files.push(named);
    for (const extra of findMatching(allFiles, spec.match)) {
      if (!files.includes(extra)) files.push(extra);
    }
    if (files.length === 0) continue;

    const minCount = spec.minCount ?? 1;
    let merged = 0;

    for (const file of files) {
      const bag = new Map<string, LocalEntry>();
      const cache = new Map<string, CleanCacheValue>();

      if (spec.kind === 'wordlist') {
        for await (const line of iterateLines(file)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const parts = trimmed.split(/\s+/);
          const rawWord = parts[0];
          const count = parts.length > 1 && /^\d+$/.test(parts[1]) ? Number(parts[1]) : 1;
          const res = cleanPiece(rawWord, { rejectUppercase: true, rejectStopwords: true });
          if (!res.ok) continue;
          const entry = bag.get(res.word.key) ?? {
            display: res.word.display,
            count: 0,
            lower: 0,
            upperMid: 0,
          };
          entry.count += count;
          entry.lower += count;
          bag.set(res.word.key, entry);
        }
      } else if (spec.kind === 'jsonl-text') {
        for await (const line of iterateLines(file)) {
          if (!line.trim()) continue;
          let row: Record<string, unknown>;
          try {
            row = JSON.parse(line) as Record<string, unknown>;
          } catch {
            continue;
          }
          const value = row[spec.jsonField ?? 'text'];
          if (typeof value === 'string' && value.length > 0) scanText(bag, cache, value);
        }
      } else {
        for await (const line of iterateLines(file)) {
          if (!line.trim()) continue;
          let text = line;
          if (spec.stripLeadingId) {
            const tab = line.indexOf('\t');
            if (tab >= 0) text = line.slice(tab + 1);
          }
          scanText(bag, cache, text);
        }
      }

      for (const [key, local] of bag) {
        if (local.count < minCount) continue;
        let entry = global.get(key);
        if (!entry) {
          entry = {
            display: local.display,
            count: 0,
            lower: 0,
            upperMid: 0,
            nonWebLower: 0,
            nonWebUpperMid: 0,
            sources: new Set(),
          };
          global.set(key, entry);
        }
        entry.count += local.count;
        entry.lower += local.lower;
        entry.upperMid += local.upperMid;
        if (!spec.web) {
          entry.nonWebLower += local.lower;
          entry.nonWebUpperMid += local.upperMid;
        }
        entry.sources.add(spec.id);
      }
      merged += bag.size;
      void merged;
      // Release this file's data before the next file.
      bag.clear();
      cache.clear();
    }
    perSourceCounts.set(spec.id, merged);
  }

  // ---------------------------------------------------------------- filter

  type RejectReason2 = 'proper_noun' | 'english_word' | 'foreign_ending' | 'foreign_c';
  const rejectCounts = new Map<RejectReason2, number>();
  const rejectExamples = new Map<RejectReason2, string[]>();
  const rejects: Array<Record<string, string | number>> = [];
  const glossed: Array<Record<string, string | number>> = [];
  const needsGloss: Array<Record<string, string | number>> = [];
  const oneSourceSkipped = { count: 0 };

  const reject = (
    word: string,
    reason: RejectReason2,
    g: GlobalEntry,
  ): void => {
    rejectCounts.set(reason, (rejectCounts.get(reason) ?? 0) + 1);
    const list = rejectExamples.get(reason) ?? [];
    if (list.length < 10) list.push(word);
    rejectExamples.set(reason, list);
    rejects.push({
      word,
      reason,
      source_count: g.sources.size,
      sources: [...g.sources].sort().join(';'),
      corpus_count: g.count,
      upper_mid: g.upperMid,
      lower: g.lower,
    });
  };

  const classify = (key: string, g: GlobalEntry): RejectReason2 | null => {
    const word = g.display;
    if (ENGLISH_LEAKS.has(word)) return 'english_word';
    // Proper noun: mostly capitalized in the middle of a sentence.
    // A word with a Kaikki gloss is never dropped as a proper noun.
    if (!kaikkiWords.get(key)?.gloss) {
      // Web dumps title-case many words, so use non-web casing when it exists.
      const nonWebCased = g.nonWebLower + g.nonWebUpperMid;
      let upper: number;
      let lower: number;
      let threshold: number;
      if (nonWebCased >= 5) {
        upper = g.nonWebUpperMid;
        lower = g.nonWebLower;
        threshold = 0.8;
      } else {
        // Web-only word: require very strong case evidence (title-case noise).
        upper = g.upperMid;
        lower = g.lower;
        threshold = 0.95;
      }
      const cased = lower + upper;
      if (upper >= 5 && cased > 0 && upper / cased >= threshold) return 'proper_noun';
    }
    // Shona words end in a vowel.
    if (/[bcdfghjkmnpqrstvwxyz]$/.test(word)) return 'foreign_ending';
    // Shona 'c' only appears in the 'ch' digraph.
    if (/c(?!h)/.test(word)) return 'foreign_c';
    return null;
  };

  for (const [key, g] of global) {
    if (g.sources.size < 2) {
      oneSourceSkipped.count += 1;
      continue;
    }
    const word = g.display;
    const reason = classify(key, g);
    if (reason) {
      reject(word, reason, g);
      continue;
    }
    const k = kaikkiWords.get(key);
    const row: Record<string, string | number> = {
      word,
      tokens: key.split('\u001f').join(' '),
      source_count: g.sources.size,
      sources: [...g.sources].sort().join(';'),
      corpus_count: g.count,
      upper_mid: g.upperMid,
      lower: g.lower,
      kaikki_pos: k?.pos.join('/') ?? '',
      kaikki_gloss: k?.gloss ?? '',
      review_decision: '',
      review_pos: '',
      review_gloss: '',
      review_note: '',
    };
    if (k?.gloss) glossed.push(row);
    else needsGloss.push(row);
  }

  const sortRows = (rows: Array<Record<string, string | number>>) =>
    rows.sort(
      (a, b) =>
        Number(b.source_count) - Number(a.source_count) ||
        Number(b.corpus_count) - Number(a.corpus_count) ||
        String(a.word).localeCompare(String(b.word)),
    );
  sortRows(glossed);
  sortRows(needsGloss);
  rejects.sort(
    (a, b) =>
      Number(b.corpus_count) - Number(a.corpus_count) ||
      String(a.word).localeCompare(String(b.word)),
  );

  // ---------------------------------------------------------------- write

  const csvCell = (value: string | number): string => {
    const s = String(value);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const writeCsv = (file: string, header: string[], rows: Array<Record<string, string | number>>) => {
    const lines = [header.join(',')];
    for (const row of rows) lines.push(header.map((h) => csvCell(row[h] ?? '')).join(','));
    fs.writeFileSync(path.join(OUT_DIR, file), lines.join('\n') + '\n');
  };

  const reviewHeader = [
    'word',
    'tokens',
    'source_count',
    'sources',
    'corpus_count',
    'upper_mid',
    'lower',
    'kaikki_pos',
    'kaikki_gloss',
    'review_decision',
    'review_pos',
    'review_gloss',
    'review_note',
  ];
  writeCsv('curator-review-glossed.csv', reviewHeader, glossed);
  writeCsv('curator-review-needs-gloss.csv', reviewHeader, needsGloss);
  writeCsv(
    'curator-review-rejected.csv',
    ['word', 'reason', 'source_count', 'sources', 'corpus_count', 'upper_mid', 'lower'],
    rejects.map((r) => ({ ...r })),
  );

  const samples = (rows: Array<Record<string, string | number>>, n: number) =>
    rows.slice(0, n).map((r) => String(r.word)).join(', ');
  const rejectLines = [...rejectCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(
      ([reason, count]) =>
        `- ${reason}: **${count}** — examples: ${(rejectExamples.get(reason) ?? [])
          .map((w) => `\`${w}\``)
          .join(', ')}`,
    );

  const md: string[] = [];
  md.push('# Curator Review — Candidate Headwords (first pass)');
  md.push('');
  md.push(`Generated: ${new Date().toISOString()}`);
  md.push('');
  md.push('## Scope');
  md.push('');
  md.push('- Clear-licence corpus sources only. Sources with licence status "check" (CCAligned, Leipzig) are not used.');
  md.push('- Words must appear in **2 or more** clear-licence sources (source = one of the corpora below, not one file).');
  md.push('- Filters from `clean.ts` (spec §12.2) were applied when the corpus was scanned.');
  md.push('- Extra review filters: proper nouns, English leaks and non-Shona spelling. See Method.');
  md.push('- This is a review list, not a final lexicon. Every row needs reviewer sign-off and an English gloss before v1.0.');
  md.push('');
  md.push('## Results');
  md.push('');
  md.push(`- Clear-licence forms seen in 2+ sources before review filters: **${glossed.length + needsGloss.length + rejects.length}**`);
  md.push(`- After filters — already has a Kaikki gloss: **${glossed.length}** → \`output/curator-review-glossed.csv\``);
  md.push(`- After filters — needs a gloss: **${needsGloss.length}** → \`output/curator-review-needs-gloss.csv\``);
  md.push(`- Rejected by review filters: **${rejects.length}** → \`output/curator-review-rejected.csv\``);
  md.push(`- Forms seen in only 1 clear source (not in review list): **${oneSourceSkipped.count}**`);
  md.push('');
  md.push('### Reject reasons');
  md.push('');
  md.push(...(rejectLines.length > 0 ? rejectLines : ['- none']));
  md.push('');
  md.push('### Top glossed candidates');
  md.push('');
  md.push(samples(glossed, 50));
  md.push('');
  md.push('### Top candidates that need a gloss');
  md.push('');
  md.push(samples(needsGloss, 50));
  md.push('');
  md.push('## CSV columns');
  md.push('');
  md.push('| Column | Meaning |');
  md.push('|---|---|');
  md.push('| `word` | Normalised word form (tone marks removed, lowercase). |');
  md.push('| `tokens` | Alphabet units, split by spaces. |');
  md.push('| `source_count` | Number of clear-licence corpora where the word appears. |');
  md.push('| `sources` | Corpus ids, separated by `;`. |');
  md.push('| `corpus_count` | Total occurrences in the clear-licence corpora. |');
  md.push('| `upper_mid` | Times the word was capitalized in the middle of a sentence (name signal). |');
  md.push('| `lower` | Times the word was lowercase. |');
  md.push('| `kaikki_pos` | Part of speech from Kaikki/Wiktionary (glossed file only). |');
  md.push('| `kaikki_gloss` | English gloss from Kaikki/Wiktionary (glossed file only). |');
  md.push('| `review_decision` | Blank for the reviewer: `accept`, `reject`, `fix`, or `merge`. |');
  md.push('| `review_pos` | Blank for the reviewer: part of speech. |');
  md.push('| `review_gloss` | Blank for the reviewer: English gloss. |');
  md.push('| `review_note` | Blank for the reviewer: notes. |');
  md.push('');
  md.push('Rows are sorted by `source_count` (high to low), then `corpus_count` (high to low), then word.');
  md.push('');
  md.push('## Method');
  md.push('');
  md.push('- Corpus scan keeps case evidence. A word is flagged `proper_noun` when it was capitalized in the middle of a sentence at least 5 times and at least 80% of its non-sentence-start occurrences are capitalized (95% when only web sources have case evidence). A capital only counts as name evidence when the word follows a plain space: capitals at sentence starts and after punctuation (comma, colon, quote, heading) are ignored, because Shona direct speech and headlines use capitals. Web dumps (MADLAD, mC4) title-case many words, so non-web sources (OPUS, Wikipedia, speech) give the casing evidence when they have at least 5 cased occurrences; web evidence is the fallback. A word with a Kaikki gloss is never dropped as a proper noun.');
  md.push('- `english_word` uses a list of common English words and web/UI terms that are not already English stopwords (`free` was a top corpus word).');
  md.push('- `foreign_ending`: Shona words end in a vowel. Forms that end in a consonant are dropped as foreign words or noise. No usable Kaikki word ends in a consonant.');
  md.push('- `foreign_c`: in Shona, `c` only appears in `ch`. Forms with another `c` are dropped. No usable Kaikki word has another `c`.');
  md.push('- Web dumps (MADLAD, mC4) still keep only forms seen at least 3 times in one file, as in the audit.');
  md.push('- Kaikki words are joined on `token_key`. `curator-review-glossed.csv` holds rows with a non-empty Kaikki gloss; all other rows are in `curator-review-needs-gloss.csv`.');
  md.push('');
  md.push('## Clear-licence sources used');
  md.push('');
  md.push('| Source id | Name | Licence |');
  md.push('|---|---|---|');
  for (const spec of CORPUS_SPECS) {
    if (spec.licenceStatus !== 'clear') continue;
    if (!perSourceCounts.has(spec.id)) continue;
    md.push(`| ${spec.id} | ${spec.name} | ${spec.licence} |`);
  }

  fs.writeFileSync(path.join(OUT_DIR, 'curator-review-report.md'), md.join('\n') + '\n');

  console.log('Curator review list');
  console.log(`  2+ source forms: ${glossed.length + needsGloss.length + rejects.length}`);
  console.log(`  glossed (Kaikki): ${glossed.length}`);
  console.log(`  needs gloss: ${needsGloss.length}`);
  console.log(`  rejected: ${rejects.length} (${[...rejectCounts.entries()].map(([k, v]) => `${k} ${v}`).join(', ')})`);
  console.log(`  files: ${path.relative(process.cwd(), OUT_DIR)}/curator-review-*.csv`);
}

void main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
