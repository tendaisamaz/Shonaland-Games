import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { openDb } from './db.js';
import { cleanHeadword, statusFor } from './normalize.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CSV = path.join(
  __dirname, '..', '..', 'Dictionary', 'Processed', 'shona_dictionary_entries.csv',
);

// Seed the database from the dictionary entries CSV (idempotent: wipes and
// reloads). Every OCR-flagged row is placed in the review queue.
export function importCsv(csvPath = process.env.CSV || DEFAULT_CSV) {
  const db = openDb();
  const raw = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
  const records = parse(raw, {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
  });

  const insert = db.prepare(`
    INSERT INTO entries
      (headword, headword_clean, part_of_speech, definition, example,
       dialect, notes, flag, source_page, is_multiword, is_verb_stem, status)
    VALUES
      (@headword, @headword_clean, @part_of_speech, @definition, @example,
       @dialect, @notes, @flag, @source_page, @is_multiword, @is_verb_stem, @status)
  `);

  const load = db.transaction(() => {
    db.prepare('DELETE FROM reviews').run();
    db.prepare('DELETE FROM entries').run();
    db.prepare("DELETE FROM sqlite_sequence WHERE name = 'entries'").run();
    db.prepare("DELETE FROM sqlite_sequence WHERE name = 'reviews'").run();
    for (const r of records) {
      const { clean, isVerbStem, isMultiword } = cleanHeadword(r.headword);
      insert.run({
        headword: (r.headword || '').trim(),
        headword_clean: clean,
        part_of_speech: r.part_of_speech || '',
        definition: r.definition || '',
        example: r.example || '',
        dialect: r.dialect || '',
        notes: r.notes || '',
        flag: r.flag || '',
        source_page: r.source_page || '',
        is_multiword: isMultiword ? 1 : 0,
        is_verb_stem: isVerbStem ? 1 : 0,
        status: statusFor(r.flag),
      });
    }
  });

  load();

  const stats = db.prepare('SELECT status, COUNT(*) AS n FROM entries GROUP BY status').all();
  console.log(`imported ${records.length} rows -> ${db.name}`);
  for (const s of stats) console.log(`  ${s.status}: ${s.n}`);
  db.close();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  importCsv();
}
