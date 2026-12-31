// Loads the bundled draft word list into public.lexicon_words for one word-list version.
// Server-side word checks read only this table, never the app bundle.
//
// Usage:
//   DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres" node load-lexicon.mjs [version]
//
// Default version is 0.1.0-draft (the bundled word list in apps/mobile/src/data/lexicon-words.json).
// Local database first. Running it against the hosted project needs a plain description and an OK.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { wordKey } from '../../packages/core/src/lexicon.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const lexiconVersion = process.argv[2] ?? '0.1.0-draft';
const databaseUrl = process.env.DATABASE_URL ?? '';

if (!databaseUrl) {
  console.error('Set DATABASE_URL to the local database connection string, then run again.');
  process.exit(1);
}

const words = JSON.parse(await fs.readFile(path.join(root, 'apps/mobile/src/data/lexicon-words.json'), 'utf8'));
const keys = new Set();
let skipped = 0;
for (const word of words) {
  const key = wordKey(word);
  if (key === null) skipped += 1;
  else keys.add(key);
}

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  const allKeys = [...keys];
  const batchSize = 4000;
  for (let offset = 0; offset < allKeys.length; offset += batchSize) {
    const batch = allKeys.slice(offset, offset + batchSize);
    await client.query(
      `insert into public.lexicon_words (lexicon_version, token_key)
       select $1, unnest($2::text[])
       on conflict (lexicon_version, token_key) do nothing`,
      [lexiconVersion, batch],
    );
  }
  const count = await client.query('select count(*)::int as n from public.lexicon_words where lexicon_version = $1', [
    lexiconVersion,
  ]);
  console.log(
    `Loaded ${lexiconVersion}: ${count.rows[0].n} word keys from ${words.length} words (${skipped} unplayable words skipped).`,
  );
} finally {
  await client.end();
}
