const state = {
  status: 'needs_review',
  flag: '',
  q: '',
  multiword: false,
  page: 1,
  limit: 50,
  selectedId: null,
};

const $ = (sel) => document.querySelector(sel);

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
  ));
}

async function loadStats() {
  const s = await api('/api/stats');
  const statusNames = { needs_review: 'Needs review', accepted: 'Accepted', approved: 'Approved', edited: 'Edited', rejected: 'Rejected' };
  $('#stats').innerHTML =
    `<span class="total">${s.total.toLocaleString()} entries</span>` +
    s.byStatus.map((r) => `<span class="stat status-${r.status}">${statusNames[r.status] || r.status}: ${r.n.toLocaleString()}</span>`).join('');
}

function buildQuery() {
  const p = new URLSearchParams({ page: state.page, limit: state.limit });
  if (state.status) p.set('status', state.status);
  if (state.flag) p.set('flag', state.flag);
  if (state.q) p.set('q', state.q);
  if (state.multiword) p.set('multiword', '1');
  return p.toString();
}

async function loadQueue() {
  const data = await api(`/api/entries?${buildQuery()}`);
  const el = $('#queue');
  el.innerHTML = data.rows.map((r) => `
    <div class="queue-item ${r.id === state.selectedId ? 'selected' : ''}" data-id="${r.id}">
      <div class="qi-head">
        <span class="qi-word">${esc(r.headword)}</span>
        <span class="qi-pos">${esc(r.part_of_speech)}</span>
      </div>
      <div class="qi-meta">
        ${r.flag ? `<span class="badge flag">${esc(r.flag)}</span>` : ''}
        <span class="badge status-${r.status}">${esc(r.status)}</span>
        <span class="qi-page">${esc(r.source_page)}</span>
      </div>
      <div class="qi-def">${esc((r.definition || '').slice(0, 140))}</div>
    </div>
  `).join('');
  el.querySelectorAll('.queue-item').forEach((item) =>
    item.addEventListener('click', () => openDetail(Number(item.dataset.id))));

  const totalPages = Math.max(1, Math.ceil(data.total / data.limit));
  $('#pager').innerHTML = `
    <button id="prev" ${state.page <= 1 ? 'disabled' : ''}>‹ Prev</button>
    <span>${data.total.toLocaleString()} results · page ${state.page} / ${totalPages}</span>
    <button id="next" ${state.page >= totalPages ? 'disabled' : ''}>Next ›</button>
  `;
  $('#prev').addEventListener('click', () => { state.page--; loadQueue(); });
  $('#next').addEventListener('click', () => { state.page++; loadQueue(); });
}

async function openDetail(id) {
  state.selectedId = id;
  const r = await api(`/api/entries/${id}`);
  const el = $('#detail');
  el.classList.remove('hidden');
  el.innerHTML = `
    <div class="detail-head">
      <h2>Entry #${r.id}</h2>
      <button id="close">✕</button>
    </div>
    <form id="editForm">
      <label>Headword <input name="headword" value="${esc(r.headword)}" /></label>
      <label>Cleaned <input name="headword_clean" value="${esc(r.headword_clean)}" readonly /></label>
      <label>Part of speech <input name="part_of_speech" value="${esc(r.part_of_speech)}" /></label>
      <label>Definition <textarea name="definition" rows="5">${esc(r.definition)}</textarea></label>
      <label>Example <textarea name="example" rows="2">${esc(r.example)}</textarea></label>
      <label>Dialect <input name="dialect" value="${esc(r.dialect)}" /></label>
      <label>Notes <textarea name="notes" rows="2">${esc(r.notes)}</textarea></label>
      <label>Flag <input name="flag" value="${esc(r.flag)}" /></label>
      <label>Source <input name="source_page" value="${esc(r.source_page)}" /></label>
      <div class="actions">
        <button type="submit" class="primary">Save edits</button>
        <button type="button" id="approve">Approve</button>
        <button type="button" id="reject">Reject</button>
      </div>
    </form>
    <div class="history">
      <h3>History</h3>
      ${(r.history || []).map((h) => `<div>${esc(h.created_at)} — ${esc(h.action)} ${h.reviewer ? 'by ' + esc(h.reviewer) : ''}</div>`).join('') || '<div>No changes yet</div>'}
    </div>
  `;
  $('#close').addEventListener('click', () => { el.classList.add('hidden'); state.selectedId = null; loadQueue(); });
  $('#editForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const body = Object.fromEntries(fd.entries());
    await api(`/api/entries/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
    await Promise.all([loadStats(), loadQueue(), openDetail(id)]);
  });
  $('#approve').addEventListener('click', () => setStatus(id, 'approved'));
  $('#reject').addEventListener('click', () => setStatus(id, 'rejected'));
}

async function setStatus(id, status) {
  await api(`/api/entries/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) });
  await Promise.all([loadStats(), loadQueue()]);
  openDetail(id);
}

function wireFilters() {
  $('#statusFilter').addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; loadQueue(); });
  $('#flagFilter').addEventListener('change', (e) => { state.flag = e.target.value; state.page = 1; loadQueue(); });
  $('#multiwordOnly').addEventListener('change', (e) => { state.multiword = e.target.checked; state.page = 1; loadQueue(); });
  let debounce;
  $('#search').addEventListener('input', (e) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => { state.q = e.target.value.trim(); state.page = 1; loadQueue(); }, 250);
  });
}

wireFilters();
loadStats();
loadQueue();
