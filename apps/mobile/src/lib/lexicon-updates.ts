// Small manifest check for the Settings / About screens. The full local store
// lives in packages/engine; the mobile adapter is wired in a later phase.

export interface LexiconManifestInfo {
  schemaVersion: number;
  version: string;
  tileSetVersion: string;
  minAppVersion: string;
  buildDate: string;
  wordCount: number;
  sha256: string;
  downloadUrl: string;
  [key: string]: unknown;
}

export type UpdateKind = 'none' | 'compatible' | 'breaking';

export type UpdateCheckStatus = 'idle' | 'checking' | 'up-to-date' | 'compatible' | 'breaking' | 'blocked' | 'invalid' | 'error';

export interface UpdateCheckResult {
  status: UpdateCheckStatus;
  message: string;
  manifest?: LexiconManifestInfo;
  kind?: UpdateKind;
}

interface SemVer {
  major: number;
  minor: number;
  patch: number;
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/;

function parseVersion(version: string): SemVer | null {
  const match = SEMVER.exec(version.trim());
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

function compareVersions(a: SemVer, b: SemVer): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

function validManifest(value: unknown): value is LexiconManifestInfo {
  if (!value || typeof value !== 'object') return false;
  const manifest = value as Record<string, unknown>;
  if (manifest.schemaVersion !== 1) return false;
  for (const key of ['version', 'tileSetVersion', 'minAppVersion', 'buildDate', 'downloadUrl']) {
    if (typeof manifest[key] !== 'string' || (manifest[key] as string).trim() === '') return false;
  }
  if (typeof manifest.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(manifest.sha256)) return false;
  if (!/^https:\/\//.test(String(manifest.downloadUrl))) return false;
  if (typeof manifest.wordCount !== 'number' || !Number.isInteger(manifest.wordCount) || manifest.wordCount < 0) return false;
  return true;
}

/**
 * Check a fetched manifest against the active lexicon and app version.
 * A compatible (MINOR/PATCH) update must keep the same tile set.
 */
export function evaluateManifest(
  manifestInput: unknown,
  opts: { currentVersion: string; currentTileSetVersion: string; appVersion: string },
): UpdateCheckResult {
  if (!validManifest(manifestInput)) {
    return { status: 'invalid', message: 'The update manifest is not valid.' };
  }
  const manifest = manifestInput;
  const current = parseVersion(opts.currentVersion);
  const next = parseVersion(manifest.version);
  const app = parseVersion(opts.appVersion);
  const minApp = parseVersion(manifest.minAppVersion);
  if (!current || !next || !app || !minApp) {
    return { status: 'invalid', message: 'The version numbers in the manifest are not valid.', manifest };
  }
  if (compareVersions(app, minApp) < 0) {
    return {
      status: 'blocked',
      message: `This word list needs app version ${manifest.minAppVersion} or newer.`,
      manifest,
    };
  }
  const order = compareVersions(next, current);
  const kind: UpdateKind = order <= 0 ? 'none' : next.major > current.major ? 'breaking' : 'compatible';
  if (kind === 'none') {
    return { status: 'up-to-date', message: 'Your word list is up to date.', manifest, kind };
  }
  if (kind === 'compatible' && manifest.tileSetVersion !== opts.currentTileSetVersion) {
    return {
      status: 'invalid',
      message: 'This update changes the tile set, so it needs a new app version.',
      manifest,
    };
  }
  if (kind === 'compatible') {
    return {
      status: 'compatible',
      message: `Word list ${manifest.version} is ready to download.`,
      manifest,
      kind,
    };
  }
  return {
    status: 'breaking',
    message: `Word list ${manifest.version} is a new major version. Update the app or finish current games first.`,
    manifest,
    kind,
  };
}

export async function checkForLexiconUpdate(
  manifestUrl: string,
  opts: { currentVersion: string; currentTileSetVersion: string; appVersion: string; fetchImpl?: typeof fetch },
): Promise<UpdateCheckResult> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
  try {
    const response = await fetchImpl(manifestUrl, { signal: controller?.signal });
    if (!response.ok) {
      return { status: 'error', message: `Update check failed (HTTP ${response.status}).` };
    }
    const manifest: unknown = await response.json();
    return evaluateManifest(manifest, opts);
  } catch {
    return { status: 'error', message: 'Could not check for updates. Check your connection or the update URL.' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
