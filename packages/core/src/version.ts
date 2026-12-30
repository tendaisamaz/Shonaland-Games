// Lexicon version rules. See docs/LEXICON_UPDATES.md.

export interface SemVer {
  major: number;
  minor: number;
  patch: number;
}

const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/;

/** Parse a MAJOR.MINOR.PATCH version. Throws on a bad version. */
export function parseVersion(version: string): SemVer {
  const m = VERSION_RE.exec(version.trim());
  if (!m) throw new Error(`Invalid version: ${version}`);
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

/** Compare two versions: -1 if a < b, 0 if equal, 1 if a > b. */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  for (const part of ['major', 'minor', 'patch'] as const) {
    if (va[part] < vb[part]) return -1;
    if (va[part] > vb[part]) return 1;
  }
  return 0;
}

/**
 * Classify the move from the current lexicon version to an available one.
 * - none: same version or a downgrade; do not update.
 * - compatible: same major; words were added or metadata changed.
 * - breaking: new major; alphabet, tileset or word removal may affect saves.
 */
export type UpdateKind = 'none' | 'compatible' | 'breaking';

export function classifyLexiconUpdate(current: string, next: string): UpdateKind {
  const cmp = compareVersions(current, next);
  if (cmp >= 0) return 'none';
  const c = parseVersion(current);
  const n = parseVersion(next);
  return n.major > c.major ? 'breaking' : 'compatible';
}

/** True when the app version meets the manifest's minimum app version. */
export function appSupportsManifest(appVersion: string, minAppVersion: string): boolean {
  return compareVersions(appVersion, minAppVersion) >= 0;
}

/** Manifest fields from docs/LEXICON_UPDATES.md §2. */
export interface LexiconManifest {
  schemaVersion: number;
  version: string;
  tileSetVersion: string;
  buildDate: string;
  wordCount: number;
  alphabetHash: string;
  tilesetHash: string;
  sha256: string;
  sizeBytes: number;
  minAppVersion: string;
  downloadUrl: string;
  licence: string;
  attributionUrl: string;
}

/** Check a manifest before the app trusts it. Returns a list of problems. */
export function validateManifest(manifest: unknown): string[] {
  const errors: string[] = [];
  if (!manifest || typeof manifest !== 'object') return ['manifest is not an object'];
  const m = manifest as Record<string, unknown>;

  if (typeof m.schemaVersion !== 'number' || m.schemaVersion !== 1) {
    errors.push('schemaVersion must be 1');
  }
  for (const key of ['version', 'tileSetVersion'] as const) {
    try {
      parseVersion(String(m[key] ?? ''));
    } catch {
      errors.push(`${key} is not a valid version`);
    }
  }
  for (const key of ['buildDate', 'alphabetHash', 'tilesetHash', 'minAppVersion', 'downloadUrl', 'licence', 'attributionUrl'] as const) {
    if (typeof m[key] !== 'string' || m[key].trim() === '') errors.push(`${key} is required`);
  }
  if (typeof m.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(m.sha256)) {
    errors.push('sha256 must be 64 lowercase hex characters');
  }
  if (typeof m.wordCount !== 'number' || !Number.isInteger(m.wordCount) || m.wordCount < 0) {
    errors.push('wordCount must be a non-negative integer');
  }
  if (typeof m.sizeBytes !== 'number' || !Number.isInteger(m.sizeBytes) || m.sizeBytes < 0) {
    errors.push('sizeBytes must be a non-negative integer');
  }
  if (typeof m.downloadUrl === 'string' && !/^https:\/\//.test(m.downloadUrl)) {
    errors.push('downloadUrl must use https');
  }
  return errors;
}
