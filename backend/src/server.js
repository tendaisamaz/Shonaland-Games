import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { cleanHeadword } from './normalize.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const db = openDb();

const EDITABLE = [
  'headword', 'part_of_speech', 'definition', 'example', 'dialect', 'notes',
  'flag', 'source_page',
];
const VALID_STATUS = ['accepted', 'needs_review', 'approved', 'rejected', 'edited'];

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/stats', (_req, res) => {
  const total = db.prepare('SELECT COUNT(*) AS n FROM entries').get().n;
  const byStatus = db.prepare('SELECT status, COUNT(*) AS n FROM entries GROUP BY status').all();
  const byFlag = db.prepare(
    "SELECT flag, COUNT(*) AS n FROM entries WHERE flag != '' GROUP BY flag ORDER BY n DESC",
  ).all();
  res.json({ total, byStatus, byFlag });
});

app.get('/api/entries', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const where = [];
  const params = {};
  if (req.query.status) { where.push('status = @status'); params.status = req.query.status; }
  if (req.query.flag) { where.push('flag = @flag'); params.flag = req.query.flag; }
  if (req.query.multiword === '0' || req.query.multiword === '1') {
    where.push('is_multiword = @multiword');
    params.multiword = Number(req.query.multiword);
  }
  if (req.query.q) {
    where.push('(headword LIKE @q OR headword_clean LIKE @q OR definition LIKE @q)');
    params.q = `%${req.query.q}%`;
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS n FROM entries ${whereSql}`).get(params).n;
  const offset = (page - 1) * limit;
  const rows = db.prepare(`
    SELECT * FROM entries ${whereSql}
    ORDER BY CASE flag WHEN '' THEN 1 ELSE 0 END, id
    LIMIT @limit OFFSET @offset
  `).all({ ...params, limit, offset });
  res.json({ total, page, limit, rows });
});

app.get('/api/entries/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM entries WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'not found' });
  const history = db.prepare(
    'SELECT action, reviewer, created_at FROM reviews WHERE entry_id = ? ORDER BY id DESC LIMIT 10',
  ).all(row.id);
  res.json({ ...row, history });
});

app.patch('/api/entries/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM entries WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'not found' });

  const next = { ...existing };
  for (const k of EDITABLE) {
    if (k in req.body) next[k] = String(req.body[k] ?? '').trim();
  }
  if ('headword' in req.body) {
    const { clean, isVerbStem, isMultiword } = cleanHeadword(req.body.headword);
    next.headword_clean = clean;
    next.is_verb_stem = isVerbStem ? 1 : 0;
    next.is_multiword = isMultiword ? 1 : 0;
  }
  next.status = 'edited';

  db.prepare(`
    UPDATE entries SET
      headword = @headword, headword_clean = @headword_clean,
      part_of_speech = @part_of_speech, definition = @definition,
      example = @example, dialect = @dialect, notes = @notes,
      flag = @flag, source_page = @source_page,
      is_multiword = @is_multiword, is_verb_stem = @is_verb_stem,
      status = @status, updated_at = datetime('now')
    WHERE id = @id
  `).run({ ...next, id: existing.id });

  db.prepare(
    'INSERT INTO reviews (entry_id, action, before_json, after_json, reviewer) VALUES (?, ?, ?, ?, ?)',
  ).run(existing.id, 'edit', JSON.stringify(existing), JSON.stringify(next), req.body.reviewer || '');

  res.json(db.prepare('SELECT * FROM entries WHERE id = ?').get(existing.id));
});

app.post('/api/entries/:id/status', (req, res) => {
  const existing = db.prepare('SELECT * FROM entries WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'not found' });
  const status = req.body.status;
  if (!VALID_STATUS.includes(status)) {
    return res.status(400).json({ error: `status must be one of ${VALID_STATUS.join(', ')}` });
  }
  db.prepare(
    "UPDATE entries SET status = @status, updated_at = datetime('now') WHERE id = @id",
  ).run({ status, id: existing.id });
  const after = { ...existing, status };
  db.prepare(
    'INSERT INTO reviews (entry_id, action, before_json, after_json, reviewer) VALUES (?, ?, ?, ?, ?)',
  ).run(existing.id, `status:${status}`, JSON.stringify(existing), JSON.stringify(after), req.body.reviewer || '');
  res.json(after);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Review backend running at http://localhost:${PORT}`));
