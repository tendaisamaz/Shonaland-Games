// Shared normalization helpers for the Shona dictionary entries.

const STRIP_GLYPHS = /[«»\u201c\u201d"(){}|*+=_~@#$%^&]/g;

// Produce a game-ready headword from the raw OCR'd headword:
//  - remove the [variant] tail (keep the primary form)
//  - strip OCR glyph noise
//  - strip a leading verb-stem dash ("-bata" -> "bata")
//  - collapse whitespace and lowercase
export function cleanHeadword(rawHeadword) {
  const raw = (rawHeadword || '').trim();
  const isVerbStem = raw.startsWith('-');
  let s = raw.split('[')[0];
  s = s.replace(STRIP_GLYPHS, '');
  s = s.replace(/^\s*-\s*/, '');
  s = s.replace(/\s+/g, ' ').trim();
  return { clean: s.toLowerCase(), isVerbStem, isMultiword: /\s/.test(s) };
}

// Entries with any OCR uncertainty flag go to the human review queue.
// Clean entries are accepted automatically (still editable later).
export function statusFor(flag) {
  return flag && flag.trim() ? 'needs_review' : 'accepted';
}
