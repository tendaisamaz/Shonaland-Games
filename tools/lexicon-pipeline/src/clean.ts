// Clean-stage rules from spec §12.2, used by the audit (stage 0).
import { tokenise } from '../../../packages/core/src/tokenise.ts';
import { tokenKey } from '../../../packages/core/src/alphabet.ts';

export const MIN_TOKENS = 2;
export const MAX_TOKENS = 15;

export type RejectReason =
  | 'uppercase'
  | 'lxq'
  | 'characters'
  | 'url'
  | 'repeated'
  | 'stopword'
  | 'untokenisable'
  | 'too_short'
  | 'too_long';

export interface CleanWord {
  display: string;
  tokens: string[];
  key: string;
}

export type CleanResult =
  | { ok: true; word: CleanWord }
  | { ok: false; reason: RejectReason };

export interface CleanOptions {
  /** Reject a word with uppercase letters before lowercasing (likely a proper noun). */
  rejectUppercase: boolean;
  /** Reject English stopwords that leak in from web text. */
  rejectStopwords: boolean;
}

// Common English stopwords. Used to drop English contamination in web text.
export const ENGLISH_STOPWORDS: ReadonlySet<string> = new Set([
  'a', 'about', 'after', 'all', 'also', 'an', 'and', 'any', 'are', 'as', 'at',
  'be', 'been', 'before', 'being', 'both', 'but', 'by', 'can', 'could', 'did',
  'do', 'does', 'each', 'few', 'for', 'from', 'had', 'has', 'have', 'he', 'her',
  'here', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'just',
  'more', 'most', 'no', 'nor', 'not', 'of', 'on', 'only', 'or', 'other', 'our',
  'out', 'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than', 'that',
  'the', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those',
  'to', 'too', 'under', 'up', 'very', 'was', 'we', 'were', 'what', 'when',
  'where', 'which', 'who', 'why', 'will', 'with', 'would', 'you', 'your',
]);

/** Remove tone marks and other combining marks: "fá" -> "fa". */
export function stripDiacritics(input: string): string {
  return input.normalize('NFD').replace(/\p{M}+/gu, '');
}

/** Split a headword on spaces and hyphens, as spec §12.2 says. */
export function splitHeadword(raw: string): string[] {
  return raw.split(/[\s-]+/).filter((piece) => piece.length > 0);
}

/**
 * Check one word or word piece. `raw` is the original text before any change.
 * Returns the normalised display form, tokens and token_key when usable.
 */
export function cleanPiece(raw: string, opts: CleanOptions): CleanResult {
  if (opts.rejectUppercase && /\p{Lu}/u.test(raw)) {
    return { ok: false, reason: 'uppercase' };
  }

  let word = stripDiacritics(raw)
    .toLowerCase()
    .replace(/[\u2019\u0060]/g, "'")
    .trim();

  if (word.length === 0) return { ok: false, reason: 'characters' };

  // URL / HTML fragments (checked before the character test so they get their own reason).
  if (/https?:\/\/|www\.|<[^>]*>|&[a-z]+;|\.(com|org|net|zw)\b/i.test(word)) {
    return { ok: false, reason: 'url' };
  }

  // Digits and any character outside a-z and apostrophe.
  if (!/^[a-z']+$/.test(word)) return { ok: false, reason: 'characters' };

  // Letters not in the Shona alphabet.
  if (/[lxq]/.test(word)) return { ok: false, reason: 'lxq' };

  // Repeated character runs over 3, for example "aaab".
  if (/(.)\1{3,}/.test(word)) return { ok: false, reason: 'repeated' };

  if (opts.rejectStopwords && ENGLISH_STOPWORDS.has(word)) {
    return { ok: false, reason: 'stopword' };
  }

  const tokens = tokenise(word);
  if (tokens === null) return { ok: false, reason: 'untokenisable' };

  if (tokens.length < MIN_TOKENS) return { ok: false, reason: 'too_short' };
  if (tokens.length > MAX_TOKENS) return { ok: false, reason: 'too_long' };

  return { ok: true, word: { display: word, tokens, key: tokenKey(tokens) } };
}

export class RejectLog {
  private counts = new Map<RejectReason, number>();
  private examples = new Map<RejectReason, string[]>();

  add(reason: RejectReason, raw: string): void {
    this.counts.set(reason, (this.counts.get(reason) ?? 0) + 1);
    const list = this.examples.get(reason) ?? [];
    if (list.length < 8 && !list.includes(raw)) list.push(raw);
    this.examples.set(reason, list);
  }

  merge(other: RejectLog): void {
    for (const [reason, count] of other.counts) {
      this.counts.set(reason, (this.counts.get(reason) ?? 0) + count);
    }
    for (const [reason, raws] of other.examples) {
      const list = this.examples.get(reason) ?? [];
      for (const raw of raws) {
        if (list.length < 8 && !list.includes(raw)) list.push(raw);
      }
      this.examples.set(reason, list);
    }
  }

  toJSON(): { counts: Record<string, number>; examples: Record<string, string[]> } {
    const counts: Record<string, number> = {};
    for (const [reason, count] of [...this.counts].sort((a, b) => b[1] - a[1])) {
      counts[reason] = count;
    }
    return { counts, examples: Object.fromEntries(this.examples) };
  }
}
