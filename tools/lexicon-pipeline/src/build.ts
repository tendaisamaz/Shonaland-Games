#!/usr/bin/env node
// Phase 3 build: ingest -> tokenise -> enrich -> derive -> tileset -> validate -> package.
// Default inputs: output/curator-review-glossed.csv and output/curator-review-needs-gloss.csv.
// Run: node src/build.ts
//      node src/build.ts --input=<csv[,csv...]> --out=<dir> --version=<v> --build-date=<YYYY-MM-DD>

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ingestReviewFiles, type IngestStats } from './ingest.ts';
import { runTokeniseStage, tokeniseGateError, writeUnrecognised, type TokeniseResult } from './tokenise.ts';
import { deriveAlphabet, type DerivedAlphabet } from './derive.ts';
import { enrichWords } from './enrich.ts';
import { generateTileset, type GeneratedTileset } from './tileset.ts';
import { validateBuild, type BuildValidationResult } from './validate.ts';
import { packageLexicon, type PackageResult } from './package.ts';
import type { EnrichedWord } from './types.ts';

const PIPELINE_DIR = path.resolve(import.meta.dirname, '..');
const DEFAULT_INPUTS = [
  path.join(PIPELINE_DIR, 'output/curator-review-glossed.csv'),
  path.join(PIPELINE_DIR, 'output/curator-review-needs-gloss.csv'),
];

export interface BuildOptions {
  inputPaths: string[];
  outDir: string;
  version: string;
  buildDate: string;
  baseUrl: string;
  tileSetVersion?: string;
  minAppVersion?: string;
  licence?: string;
  attributionUrl?: string;
  kaikkiSourceDate?: string;
  weight?: 'uniform' | 'corpus';
  /** When true, every word needs a gloss and POS (v1 gate). Default: allow needs_gloss entries. */
  requireGloss?: boolean;
}

export interface BuildResult {
  words: EnrichedWord[];
  derived: DerivedAlphabet;
  tileset: GeneratedTileset;
  validation: BuildValidationResult;
  packageResult: PackageResult;
  stats: IngestStats;
  tokenise: TokeniseResult;
}

function writeBuildReport(
  outDir: string,
  opts: BuildOptions,
  result: Omit<BuildResult, 'packageResult'> & { packageResult: PackageResult },
): string {
  const { stats, tokenise, derived, tileset, validation, packageResult } = result;
  const md: string[] = [];
  md.push(`# Lexicon Build Report — ${opts.version}`);
  md.push('');
  md.push(`Build date: ${opts.buildDate}`);
  md.push('');
  md.push('## Result');
  md.push('');
  md.push(`- Words in lexicon: **${result.words.length}** (reviewed: ${stats.reviewed}, unreviewed: ${stats.unreviewed}, needs gloss: ${stats.needsGloss}).`);
  md.push(`- Rows read: ${stats.rowsRead}; duplicates merged: ${stats.duplicates}.`);
  md.push(`- Without English gloss (kept as needs_gloss): ${stats.missingGloss}; without part of speech: ${stats.missingPos}.`);
  md.push(`- Dropped: clean rejects ${stats.cleanRejected}.`);
  md.push(`- Review decisions skipped: ${Object.entries(stats.skippedByDecision).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}.`);
  md.push(`- Tokenise failures: ${tokenise.failures.length} (${(tokenise.failureRate * 100).toFixed(2)}%). See \`unrecognised.txt\`.`);
  md.push(`- Derived alphabet: **${derived.units.length} units**.`);
  md.push(`- Derivation warnings: ${derived.warnings.length > 0 ? derived.warnings.join('; ') : 'none'}.`);
  md.push(`- Validation: **${validation.ok ? 'PASS' : 'FAIL'}** (T1 ${validation.t1.length} errors, T2 ${validation.t2.length}, T3 ${validation.t3.length}, lexicon ${validation.lexicon.length}).`);
  md.push('');
  if (result.words.length < 5000 || stats.unreviewed > 0 || stats.needsGloss > 0 || opts.requireGloss) {
    md.push('## Status');
    md.push('');
    if (result.words.length < 5000) {
      md.push(`- This build has ${result.words.length} words, below the spec v1.0 target of 5,000–8,000.`);
    } else if (result.words.length > 8000) {
      md.push(`- This build has ${result.words.length} words, above the spec v1.0 target of 5,000–8,000. It is a working draft from the review lists; the v1 bundle will select reviewed, glossed words.`);
    }
    if (stats.unreviewed > 0) {
      md.push(`- ${stats.unreviewed} words are unreviewed. This is a draft bundle, not a shippable v1 lexicon.`);
    }
    if (stats.needsGloss > 0) {
      md.push(`- ${stats.needsGloss} words have no English gloss yet. They are kept for later review and marked \`needs_gloss\`; their \`definition_english\` is empty.`);
    } else {
      md.push('- Every word has an English gloss and a part of speech.');
    }
    md.push('');
  }
  md.push('## Tile set');
  md.push('');
  md.push(`- Version: ${tileset.version}`);
  md.push(`- Unit tiles: ${tileset.unitTiles}; blanks: ${tileset.blankCount}; total: ${tileset.totalTiles}.`);
  md.push(`- Vowel share: ${(tileset.vowelShare * 100).toFixed(1)}%; vowels per 7-tile rack: ${tileset.vowelsPerRack.toFixed(2)}.`);
  md.push(`- Alphabet hash: \`${packageResult.alphabetHash}\``);
  md.push(`- Tileset hash: \`${packageResult.tilesetHash}\``);
  md.push('');
  md.push('| Unit | Tiles | Points | Token weight |');
  md.push('|---|---|---|---|');
  for (const unit of tileset.alphabet) {
    md.push(`| \`${unit}\` | ${tileset.counts[unit]} | ${tileset.points[unit]} | ${tileset.tokenCounts[unit]} |`);
  }
  md.push('');
  md.push('## Sources and files');
  md.push('');
  for (const input of opts.inputPaths) md.push(`- Input: \`${path.relative(PIPELINE_DIR, input)}\``);
  md.push(`- \`lexicon.sqlite\` — sha256 \`${packageResult.manifest.sha256}\`, ${packageResult.manifest.sizeBytes} bytes.`);
  md.push('- `tileset.json` — tile counts and points for every derived unit.');
  md.push('- `manifest.json` — version, hashes, download URL and licence note.');
  md.push('- `unrecognised.txt` — tokenise failures (header only when there are none).');
  md.push('- Sources and licences: see `ATTRIBUTION.md` and `docs/LEXICON_UPDATES.md`.');
  md.push('');

  const reportPath = path.join(outDir, 'lexicon-build-report.md');
  fs.writeFileSync(reportPath, md.join('\n'));
  return reportPath;
}

export function buildLexicon(opts: BuildOptions): BuildResult {
  fs.mkdirSync(opts.outDir, { recursive: true });

  const files = opts.inputPaths.map((input) => ({
    name: path.basename(input),
    text: fs.readFileSync(input, 'utf8'),
  }));
  const ingested = ingestReviewFiles(files);
  if (ingested.errors.length > 0) {
    throw new Error(`Ingest failed:\n${ingested.errors.map((e) => `  - ${e}`).join('\n')}`);
  }

  const tokenise = runTokeniseStage(ingested.words);
  writeUnrecognised(opts.outDir, tokenise.failures);
  const gate = tokeniseGateError(tokenise);
  if (gate) throw new Error(gate);

  const words = enrichWords(tokenise.words, { requireGloss: opts.requireGloss });
  const derived = deriveAlphabet(words, { weight: opts.weight ?? 'corpus' });
  const tileSetVersion = opts.tileSetVersion ?? opts.version;
  const tileset = generateTileset(derived.counts, { version: tileSetVersion });
  const validation = validateBuild(words, tileset, derived.units, { requireGloss: opts.requireGloss });
  if (!validation.ok) {
    throw new Error(`Lexicon validation failed:\n${validation.all.map((e) => `  - ${e}`).join('\n')}`);
  }

  const packageResult = packageLexicon(words, tileset, {
    outDir: opts.outDir,
    version: opts.version,
    buildDate: opts.buildDate,
    baseUrl: opts.baseUrl,
    minAppVersion: opts.minAppVersion,
    licence: opts.licence,
    attributionUrl: opts.attributionUrl,
    kaikkiSourceDate: opts.kaikkiSourceDate,
  });

  const result: BuildResult = {
    words,
    derived,
    tileset,
    validation,
    packageResult,
    stats: ingested.stats,
    tokenise,
  };
  writeBuildReport(opts.outDir, opts, result);
  return result;
}

function argRaw(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const hit = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

function defaultBuildDate(): string {
  const epoch = process.env.SOURCE_DATE_EPOCH;
  if (epoch && Number.isFinite(Number(epoch))) {
    return new Date(Number(epoch) * 1000).toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function main(): void {
  const inputArg = argRaw('input', DEFAULT_INPUTS.join(','));
  const inputPaths = inputArg.split(',').map((p) => path.resolve(p.trim())).filter(Boolean);
  const outDir = path.resolve(argRaw('out', path.join(PIPELINE_DIR, 'output')));
  const version = argRaw('version', '0.1.0-draft');
  const buildDate = argRaw('build-date', defaultBuildDate());
  const baseUrl = argRaw('base-url', 'https://example.invalid/shona-lexicon');
  const tileSetVersion = argRaw('tileset-version', version);
  const requireGloss = process.argv.slice(2).some(
    (arg) => arg === '--require-gloss' || arg === '--require-gloss=true' || arg === '--require-gloss=1',
  );

  const result = buildLexicon({
    inputPaths,
    outDir,
    version,
    buildDate,
    baseUrl,
    tileSetVersion,
    minAppVersion: argRaw('min-app-version', '1.0.0'),
    licence: argRaw('licence', 'DRAFT: pending licence review — see ATTRIBUTION.md'),
    attributionUrl: argRaw(
      'attribution-url',
      'https://github.com/tendaisamaz/Shonaland-Games/blob/main/tools/lexicon-pipeline/ATTRIBUTION.md',
    ),
    weight: argRaw('weight', 'corpus') === 'uniform' ? 'uniform' : 'corpus',
    requireGloss,
  });

  console.log(`Lexicon build ${version}`);
  console.log(`  input: ${inputPaths.map((p) => path.relative(process.cwd(), p)).join(', ')}`);
  console.log(`  rows read: ${result.stats.rowsRead} -> words: ${result.words.length} (reviewed ${result.stats.reviewed}, unreviewed ${result.stats.unreviewed}, needs gloss ${result.stats.needsGloss})`);
  console.log(`  derived alphabet: ${result.derived.units.length} units`);
  for (const warning of result.derived.warnings) console.warn(`  warning: ${warning}`);
  console.log(
    `  tile set: ${result.tileset.unitTiles} unit tiles + ${result.tileset.blankCount} blanks; vowel share ${(result.tileset.vowelShare * 100).toFixed(1)}%; vowels per rack ${result.tileset.vowelsPerRack.toFixed(2)}`,
  );
  console.log(`  validation: T1/T2/T3 pass (${result.validation.all.length} errors)`);
  console.log(`  wrote: ${path.relative(process.cwd(), result.packageResult.sqlitePath)}, tileset.json, manifest.json, lexicon-build-report.md`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error((err as Error).message);
    process.exitCode = 1;
  }
}
