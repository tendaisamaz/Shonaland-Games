// Local lexicon store (docs/LEXICON_UPDATES.md §3). Keeps a read-only bundled
// baseline and downloaded lexicon versions. A new version is copied to a temp
// file, checked (manifest, SHA-256, size, SQLite schema and meta), moved into
// place, and selected by an atomic rename of state.json. The previous version
// is kept so a saved game can resume on its exact lexicon.
//
// Uses node:fs, node:crypto and node:sqlite. Import this file directly in Node
// code; it is not exported from the package root.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  appSupportsManifest,
  classifyLexiconUpdate,
  compareVersions,
  validateManifest,
  type LexiconManifest,
  type UpdateKind,
} from '../../core/src/version.ts';

export type LexiconSource = 'bundled' | 'downloaded';

export interface LexiconRecord {
  version: string;
  tileSetVersion: string;
  source: LexiconSource;
  manifest: LexiconManifest;
  lexiconPath: string;
  manifestPath: string;
}

export interface LocalLexiconStoreOptions {
  /** Writable directory for downloaded versions, temp files and state.json. */
  storeDir: string;
  /** Read-only bundled directory with manifest.json and lexicon.sqlite. */
  bundledDir: string;
}

export interface ManifestCheckResult {
  valid: boolean;
  errors: string[];
  /** none: same version or a downgrade; compatible: MINOR/PATCH; breaking: MAJOR. */
  kind: UpdateKind;
  minAppOk: boolean;
  canDownload: boolean;
  currentVersion: string;
  availableVersion: string | null;
}

export type InstallResult =
  | { status: 'installed'; version: string; previousVersion: string; active: LexiconRecord }
  | { status: 'ignored'; reason: 'not-newer'; version: string }
  | { status: 'rejected'; errors: string[] };

interface StoredVersionRef {
  version: string;
  source: LexiconSource;
}

interface StoreState {
  current: StoredVersionRef;
  previous: StoredVersionRef | null;
}

const META_KEYS = ['schema_version', 'version', 'tile_set_version', 'word_count'] as const;

function sha256File(filePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function versionDirName(version: string): string {
  return encodeURIComponent(version);
}

/**
 * Check a lexicon file against its manifest: size, SHA-256, then SQLite
 * lexicon_meta (schema_version, version, tile_set_version, word_count).
 * Returns an empty list when the file is valid.
 */
export function verifyLexiconFile(filePath: string, manifestInput: unknown): string[] {
  const manifestErrors = validateManifest(manifestInput);
  if (manifestErrors.length > 0) return manifestErrors;
  const manifest = manifestInput as LexiconManifest;

  const errors: string[] = [];
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch (error) {
    return [`Lexicon file could not be read: ${errorMessage(error)}`];
  }
  if (stat.size !== manifest.sizeBytes) {
    errors.push(`Lexicon file size is ${stat.size}; manifest expects ${manifest.sizeBytes}`);
  }
  let hash = '';
  try {
    hash = sha256File(filePath);
  } catch (error) {
    return [`Lexicon file could not be read: ${errorMessage(error)}`];
  }
  if (hash !== manifest.sha256) {
    errors.push(`Lexicon SHA-256 is ${hash}; manifest expects ${manifest.sha256}`);
  }
  if (errors.length > 0) return errors;

  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(filePath, { readOnly: true });
    const table = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'words'")
      .get() as { name?: string } | undefined;
    if (!table) {
      errors.push('Lexicon database has no words table');
    }
    const rows = db.prepare('SELECT key, value FROM lexicon_meta').all() as Array<{ key: string; value: string }>;
    const meta = new Map(rows.map((row) => [row.key, row.value]));
    const expected: Record<(typeof META_KEYS)[number], string> = {
      schema_version: String(manifest.schemaVersion),
      version: manifest.version,
      tile_set_version: manifest.tileSetVersion,
      word_count: String(manifest.wordCount),
    };
    for (const key of META_KEYS) {
      if (!meta.has(key)) {
        errors.push(`lexicon_meta is missing ${key}`);
      } else if (meta.get(key) !== expected[key]) {
        errors.push(`lexicon_meta ${key} is "${meta.get(key)}"; manifest expects "${expected[key]}"`);
      }
    }
  } catch (error) {
    errors.push(`Lexicon database could not be read: ${errorMessage(error)}`);
  } finally {
    if (db) {
      try {
        db.close();
      } catch {
        // closing a failed open can throw; ignore it
      }
    }
  }
  return errors;
}

/**
 * Check a fetched manifest against the active lexicon and app version before
 * a download. A compatible (MINOR or PATCH) update must keep the tile set.
 */
export function checkManifest(
  manifestInput: unknown,
  opts: { currentVersion: string; currentTileSetVersion: string; appVersion: string },
): ManifestCheckResult {
  const errors = validateManifest(manifestInput);
  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      kind: 'none',
      minAppOk: false,
      canDownload: false,
      currentVersion: opts.currentVersion,
      availableVersion: null,
    };
  }
  const manifest = manifestInput as LexiconManifest;

  let minAppOk = false;
  try {
    minAppOk = appSupportsManifest(opts.appVersion, manifest.minAppVersion);
  } catch (error) {
    errors.push(`App version check failed: ${errorMessage(error)}`);
  }

  let kind: UpdateKind = 'none';
  try {
    kind = classifyLexiconUpdate(opts.currentVersion, manifest.version);
  } catch (error) {
    errors.push(`Version check failed: ${errorMessage(error)}`);
  }
  if (kind === 'compatible' && manifest.tileSetVersion !== opts.currentTileSetVersion) {
    errors.push(
      `tileSetVersion must stay ${opts.currentTileSetVersion} for a MINOR or PATCH update; manifest has ${manifest.tileSetVersion}`,
    );
  }

  const valid = errors.length === 0;
  return {
    valid,
    errors,
    kind,
    minAppOk,
    canDownload: valid && minAppOk && kind !== 'none',
    currentVersion: opts.currentVersion,
    availableVersion: manifest.version,
  };
}

function readJsonFile(filePath: string, label: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    throw new Error(`${label} could not be read: ${errorMessage(error)}`);
  }
}

function isStoredRef(value: unknown): value is StoredVersionRef {
  if (!value || typeof value !== 'object') return false;
  const ref = value as Record<string, unknown>;
  return (
    typeof ref.version === 'string' &&
    ref.version.length > 0 &&
    (ref.source === 'bundled' || ref.source === 'downloaded')
  );
}

function isStoreState(value: unknown): value is StoreState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Record<string, unknown>;
  return isStoredRef(state.current) && (state.previous === null || isStoredRef(state.previous));
}

export class LocalLexiconStore {
  readonly storeDir: string;
  readonly bundledDir: string;
  private readonly baseline: LexiconRecord;
  private readonly downloadedDir: string;
  private readonly tmpDir: string;
  private readonly statePath: string;
  private active: LexiconRecord;
  private previous: LexiconRecord | null;

  constructor(opts: LocalLexiconStoreOptions) {
    this.storeDir = opts.storeDir;
    this.bundledDir = opts.bundledDir;
    this.downloadedDir = path.join(this.storeDir, 'downloaded');
    this.tmpDir = path.join(this.storeDir, 'tmp');
    this.statePath = path.join(this.storeDir, 'state.json');
    fs.mkdirSync(this.downloadedDir, { recursive: true });
    fs.mkdirSync(this.tmpDir, { recursive: true });

    this.baseline = this.loadBaseline();

    let storedCurrent: LexiconRecord | null = null;
    let storedPrevious: LexiconRecord | null = null;
    if (fs.existsSync(this.statePath)) {
      try {
        const parsed = readJsonFile(this.statePath, 'Lexicon state');
        if (isStoreState(parsed)) {
          storedCurrent = this.resolveStoredRef(parsed.current);
          storedPrevious = parsed.previous ? this.resolveStoredRef(parsed.previous) : null;
        }
      } catch {
        // A bad state file falls back to the bundled baseline.
      }
    }

    if (!storedCurrent) {
      this.active = this.baseline;
      this.previous = null;
    } else {
      const comparison = compareVersions(this.baseline.version, storedCurrent.version);
      if (comparison >= 0) {
        // The app update brought a newer (or the same) bundled baseline.
        this.active = this.baseline;
        this.previous =
          comparison > 0
            ? storedCurrent
            : storedPrevious && storedPrevious.version !== this.baseline.version
              ? storedPrevious
              : null;
      } else {
        this.active = storedCurrent;
        this.previous = storedPrevious && storedPrevious.version !== storedCurrent.version ? storedPrevious : null;
      }
    }
  }

  private loadBaseline(): LexiconRecord {
    const manifestPath = path.join(this.bundledDir, 'manifest.json');
    const lexiconPath = path.join(this.bundledDir, 'lexicon.sqlite');
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Bundled baseline has no manifest.json in ${this.bundledDir}`);
    }
    let manifestInput: unknown;
    try {
      manifestInput = readJsonFile(manifestPath, 'Bundled baseline manifest');
    } catch (error) {
      throw new Error(`Bundled baseline is invalid: ${errorMessage(error)}`);
    }
    const errors = verifyLexiconFile(lexiconPath, manifestInput);
    if (errors.length > 0) {
      throw new Error(`Bundled baseline is invalid: ${errors.join('; ')}`);
    }
    const manifest = manifestInput as LexiconManifest;
    return {
      version: manifest.version,
      tileSetVersion: manifest.tileSetVersion,
      source: 'bundled',
      manifest,
      lexiconPath,
      manifestPath,
    };
  }

  private resolveStoredRef(ref: StoredVersionRef): LexiconRecord | null {
    if (ref.source === 'bundled') {
      return ref.version === this.baseline.version ? this.baseline : null;
    }
    const dir = path.join(this.downloadedDir, versionDirName(ref.version));
    const manifestPath = path.join(dir, 'manifest.json');
    const lexiconPath = path.join(dir, 'lexicon.sqlite');
    try {
      if (!fs.existsSync(manifestPath) || !fs.existsSync(lexiconPath)) return null;
      const manifestInput = readJsonFile(manifestPath, 'Downloaded lexicon manifest');
      if (verifyLexiconFile(lexiconPath, manifestInput).length > 0) return null;
      const manifest = manifestInput as LexiconManifest;
      if (manifest.version !== ref.version) return null;
      return {
        version: manifest.version,
        tileSetVersion: manifest.tileSetVersion,
        source: 'downloaded',
        manifest,
        lexiconPath,
        manifestPath,
      };
    } catch {
      return null;
    }
  }

  getActive(): LexiconRecord {
    return this.active;
  }

  getPrevious(): LexiconRecord | null {
    return this.previous;
  }

  /** Find the exact lexicon for a saved game version, if it is still on the device. */
  getVersion(version: string): LexiconRecord | null {
    if (version === this.baseline.version) return this.baseline;
    if (version === this.active.version) return this.active;
    if (this.previous && version === this.previous.version) return this.previous;
    return null;
  }

  /** Check a fetched manifest for this store and app version. */
  checkForUpdate(manifestInput: unknown, appVersion: string): ManifestCheckResult {
    return checkManifest(manifestInput, {
      currentVersion: this.active.version,
      currentTileSetVersion: this.active.tileSetVersion,
      appVersion,
    });
  }

  /**
   * Install a downloaded lexicon file. The file is copied to a temp path,
   * checked against the manifest, then swapped in. The downloaded file is
   * removed after it is copied. On any failure the active version stays.
   */
  install(manifestInput: unknown, downloadPath: string): InstallResult {
    const manifestErrors = validateManifest(manifestInput);
    if (manifestErrors.length > 0) return { status: 'rejected', errors: manifestErrors };
    const manifest = manifestInput as LexiconManifest;

    const kind = classifyLexiconUpdate(this.active.version, manifest.version);
    if (kind === 'none') {
      return { status: 'ignored', reason: 'not-newer', version: manifest.version };
    }
    if (kind === 'compatible' && manifest.tileSetVersion !== this.active.tileSetVersion) {
      return {
        status: 'rejected',
        errors: [
          `tileSetVersion must stay ${this.active.tileSetVersion} for a MINOR or PATCH update; manifest has ${manifest.tileSetVersion}`,
        ],
      };
    }

    const encoded = versionDirName(manifest.version);
    const tempFile = path.join(this.tmpDir, `${encoded}.sqlite.tmp`);
    fs.rmSync(tempFile, { force: true });
    try {
      fs.copyFileSync(downloadPath, tempFile);
    } catch (error) {
      fs.rmSync(tempFile, { force: true });
      return { status: 'rejected', errors: [`Downloaded file could not be copied: ${errorMessage(error)}`] };
    }
    // The downloaded file is consumed: a bad or partial download leaves nothing behind.
    if (path.resolve(downloadPath) !== path.resolve(tempFile)) {
      fs.rmSync(downloadPath, { force: true });
    }

    const fileErrors = verifyLexiconFile(tempFile, manifest);
    if (fileErrors.length > 0) {
      fs.rmSync(tempFile, { force: true });
      return { status: 'rejected', errors: fileErrors };
    }

    const versionDir = path.join(this.downloadedDir, encoded);
    const finalLexicon = path.join(versionDir, 'lexicon.sqlite');
    const finalManifest = path.join(versionDir, 'manifest.json');
    const stateTmp = path.join(this.storeDir, 'state.json.tmp');
    let pointerSwapped = false;
    try {
      // The new version is newer than the active one, so it cannot be active or previous.
      fs.rmSync(versionDir, { recursive: true, force: true });
      fs.mkdirSync(versionDir, { recursive: true });
      fs.renameSync(tempFile, finalLexicon);

      const manifestTmp = path.join(versionDir, 'manifest.json.tmp');
      fs.writeFileSync(manifestTmp, JSON.stringify(manifest, null, 2) + '\n');
      fs.renameSync(manifestTmp, finalManifest);

      const oldActive = this.active;
      const nextState: StoreState = {
        current: { version: manifest.version, source: 'downloaded' },
        previous: { version: oldActive.version, source: oldActive.source },
      };
      fs.writeFileSync(stateTmp, JSON.stringify(nextState, null, 2) + '\n');
      fs.renameSync(stateTmp, this.statePath);
      pointerSwapped = true;

      this.active = {
        version: manifest.version,
        tileSetVersion: manifest.tileSetVersion,
        source: 'downloaded',
        manifest,
        lexiconPath: finalLexicon,
        manifestPath: finalManifest,
      };
      this.previous = oldActive;
    } catch (error) {
      fs.rmSync(tempFile, { force: true });
      fs.rmSync(stateTmp, { force: true });
      if (!pointerSwapped) fs.rmSync(versionDir, { recursive: true, force: true });
      return { status: 'rejected', errors: [`Lexicon install failed: ${errorMessage(error)}`] };
    }

    this.cleanupDownloaded();
    return {
      status: 'installed',
      version: this.active.version,
      previousVersion: this.previous.version,
      active: this.active,
    };
  }

  /** Keep only the current and previous downloaded versions; bundled baseline is never removed. */
  private cleanupDownloaded(): void {
    const keep = new Set<string>();
    if (this.active.source === 'downloaded') keep.add(versionDirName(this.active.version));
    if (this.previous?.source === 'downloaded') keep.add(versionDirName(this.previous.version));
    try {
      for (const entry of fs.readdirSync(this.downloadedDir, { withFileTypes: true })) {
        if (entry.isDirectory() && !keep.has(entry.name)) {
          fs.rmSync(path.join(this.downloadedDir, entry.name), { recursive: true, force: true });
        }
      }
    } catch {
      // Cleanup is best effort; the active and previous files stay usable.
    }
  }
}
