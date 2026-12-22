// Whole-archive charts and the search-everything box.
import { claimKeywords } from './claims.js?v=20261222f';
import { yearColumns, fillYears, fmt, plural, rangeText } from './explore.js?v=20261222f';

const SET_NAMES = { 98: 'FBI Vault', 99: 'House and other releases' };

export function initArchive({ $, el, ARCHIVE, MILESTONES, READS, safeUrl, readItem }, explorer) {
  if (!ARCHIVE) return;
  const groups = new Map(ARCHIVE.groups);
  const years = Object.entries(ARCHIVE.years).map(([y, c]) => [+y, c]);
  const sets = Object.entries(ARCHIVE.sets);
  let kind = '', range = null;
  const inRange = (y) => !range || (y >= range[0] && y <= range[1]);
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  // Without a year choice every document counts. With one, only documents that carry a date can.
  const total = (g) => (range ? sum(years.filter(([y]) => inRange(y)).map(([, c]) => c[g] || 0)) : sum(sets.map(([, s]) => (s.kinds[g] || [0])[0])));

  function draw() {
    const counts = new Map(years.map(([y, c]) => [y, kind ? c[kind] || 0 : sum(Object.values(c))]));
    $('#archive-years').replaceChildren(yearColumns(el, fillYears(counts), { label: 'Dated documents by year. Choose a year, or drag across several.', range, onPick: (r) => { range = r; draw(); } }));
    const shown = kind ? total(kind) : sum([...groups.keys()].map(total));
    $('#archive-count').textContent = `${plural(shown, 'document')}${kind ? `, ${groups.get(kind).toLowerCase()}` : ''}${range ? `, dated ${rangeText(range)}` : ''}`;
    $('#archive-reset').hidden = !kind && !range;

    const rows = [...groups.keys()].map((g) => [g, total(g)]).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, rows[0][1]);
    $('#archive-kinds').replaceChildren(...rows.map(([g, n]) => {
      const b = el('button', { type: 'button', class: 'net-row', 'aria-pressed': String(kind === g), 'data-g': g }, el('span', { text: groups.get(g) }), el('span', { class: 'net-n', text: fmt(n) }), el('span', { class: 'net-bar', style: `width:${(n / max) * 100}%` }));
      b.addEventListener('click', () => { kind = kind === g ? '' : g; draw(); $(`#archive-kinds [data-g="${g}"]`).focus({ preventScroll: true }); });
      return el('li', {}, b);
    }));

    const events = MILESTONES ? MILESTONES.events.filter((e) => inRange(+e.date.slice(0, 4))) : [];
    $('#archive-events').replaceChildren(...(events.length ? events.map((e) => {
      const s = MILESTONES.sources[e.source];
      return el('li', {}, el('time', { text: e.date }), ' ', e.text, ' ', s && safeUrl(s.url) ? el('a', { href: s.url, rel: 'noopener', title: s.title, 'aria-label': `Source: ${s.title}`, text: 'Source' }) : null);
    }) : [el('li', { text: 'No case dates listed for these years.' })]));

    const found = explorer ? explorer.items.filter((i) => i.year && inRange(i.year)) : [];
    const box = $('#archive-found');
    if (!range) box.replaceChildren(el('p', { text: 'Choose a year in the chart to see the findings from it.' }));
    else if (!found.length) box.replaceChildren(el('p', { text: 'OWL has no checked findings from these years yet.' }));
    else {
      const go = el('button', { type: 'button', text: `See all ${plural(found.length, 'finding')} from ${rangeText(range)}` });
      go.addEventListener('click', () => explorer.show(range));
      box.replaceChildren(readItem(found[0]), found.length > 1 ? go : '');
    }
    drawSets();
  }

  function drawSets() {
    $('#redact-list').replaceChildren(...sets.map(([id, s]) => {
      const [docs, checked, red] = kind ? s.kinds[kind] || [0, 0, 0] : [s.documents, s.checked, s.redacted];
      const known = checked > 0 && checked >= docs * 0.9;
      const pct = known ? (red / checked) * 100 : 0;
      const pctText = !docs ? 'None of this kind' : !known ? 'Not measured' : red && pct < 1 ? 'Under 1%' : `${Math.round(pct)}%`;
      const name = SET_NAMES[id] || `Data set ${id}`;
      return el('li', { class: known ? null : 'unknown' },
        el('span', { class: 'redact-name' }, name, el('small', { text: plural(docs, 'document') })),
        el('span', { class: 'redact-strip', role: 'img', 'aria-label': `${name}: ${known ? `at least ${pctText} of documents redacted` : pctText}` }, el('span', { style: `width:${pct}%` })),
        el('span', { class: 'net-n', text: pctText }));
    }));
    $('#redact-kind').textContent = kind ? `Showing ${groups.get(kind).toLowerCase()}, all years.` : 'Showing every kind of document, all years.';
  }

  $('#archive-reset').addEventListener('click', () => { kind = ''; range = null; draw(); });
  $('#archive-dated').textContent = `The chart covers the ${fmt(ARCHIVE.dated)} documents with a date in the index, out of ${fmt(ARCHIVE.documents)}. Nearly all of those are emails.`;
  $('#archive-method').textContent = ARCHIVE.method;
  $('#archive').hidden = false;
  draw();
}

// True when a and b differ by at most one inserted, dropped, changed or swapped letter.
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const A = a.slice(i), B = b.slice(i);
  return A.slice(1) === B.slice(1) || A === B.slice(1) || A.slice(1) === B || (A[0] === B[1] && A[1] === B[0] && A.slice(2) === B.slice(2));
}
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/gi, 'o').toLowerCase();

export function initPalette({ $, el, PEOPLE, READS, CLAIMS, openDossier, openTopic, openFinding }, explorer) {
  const box = $('#palette'), open = $('#palette-open');
  const jump = (node) => { node.scrollIntoView(); node.tabIndex = -1; node.focus({ preventScroll: true }); };
  const items = [];
  const add = (type, label, more, run) => items.push({ type, label, run, a: plain(label), b: plain(more), words: plain(label).split(/[^a-z0-9]+/) });
  document.querySelectorAll('main section[id]:not([hidden])').forEach((s) => { const h = $('h2', s); if (h) add('Section', h.textContent, s.id, () => jump(s)); });
  PEOPLE.forEach((p) => add('Person', p.name, p.role, () => openDossier(p.id)));
  if (READS) READS.topics.forEach((t) => add('Topic', t.title, t.overview, () => openTopic(t.id)));
  if (CLAIMS) CLAIMS.claims.forEach((c) => add('Rumor', c.title, claimKeywords(c, CLAIMS), () => {
    history.replaceState(null, '', location.pathname + location.search); location.hash = `#claim-${c.id}`;
  }));
  document.querySelectorAll('#ledger li').forEach((li) => add('Event', $('p', li).textContent, $('time', li).textContent, () => { document.querySelectorAll('#ledger li').forEach((x) => { x.hidden = false; }); $('#ledger-more').hidden = true; jump(li); }));
  if (explorer) explorer.items.forEach((i) => add('Finding', i.summary, `${i.date || ''} ${i.text}`, () => openFinding(i)));

  const ORDER = ['Person', 'Section', 'Topic', 'Rumor', 'Event', 'Finding'];
  function search(q) {
    const ws = plain(q).split(/\s+/).filter(Boolean);
    if (!ws.length) return items.filter((i) => i.type === 'Section');
    const score = (i, fuzzy) => {
      let s = 0;
      for (const w of ws) {
        if (i.words.some((x) => x.startsWith(w))) s += 3;
        else if (i.a.includes(w)) s += 2;
        else if (i.b.includes(w)) s += 1;
        else if (fuzzy && w.length > 3 && i.words.some((x) => near(w, x))) s += 1;
        else return 0;
      }
      return s / ws.length + (ORDER.length - ORDER.indexOf(i.type)) / 10;
    };
    const run = (list, fuzzy) => list.map((i) => [score(i, fuzzy), i]).filter((x) => x[0]).sort((x, y) => y[0] - x[0]).map((x) => x[1]);
    const exact = run(items, false);
    return exact.length ? exact : run(items.filter((i) => i.type !== 'Finding'), true);
  }

  const input = el('input', { type: 'search', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'palette-list', 'aria-autocomplete': 'list', 'aria-label': 'Search everything', placeholder: 'Search people, rumors, findings, events', autocomplete: 'off', spellcheck: 'false' });
  const list = el('ul', { id: 'palette-list', role: 'listbox', 'aria-label': 'Results' });
  const status = el('p', { class: 'palette-status', 'aria-live': 'polite' });
  const close = el('button', { type: 'button', text: 'Close' });
  box.replaceChildren(el('div', { class: 'palette-top' }, input, close), list, status);
  const MAX = 40;
  let hits = [], at = 0;
  const go = (i) => { if (!hits[i]) return; const { run } = hits[i]; box.close(); run(); };
  function mark(i, scroll) {
    at = i;
    [...list.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
    const li = list.children[i];
    if (li) { input.setAttribute('aria-activedescendant', li.id); if (scroll) li.scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
  }
  function draw() {
    const all = search(input.value);
    hits = all.slice(0, MAX);
    list.replaceChildren(...hits.map((h, i) => {
      const li = el('li', { role: 'option', id: `hit-${i}` }, el('span', { class: 'hit-type', text: h.type }), el('span', { class: 'hit-label', text: h.label }));
      li.addEventListener('click', () => go(i));
      li.addEventListener('pointermove', () => { if (at !== i) mark(i); });
      return li;
    }));
    list.scrollTop = 0;
    status.textContent = !all.length ? 'Nothing matches. Try a name, a place or a date.' : !input.value.trim() ? 'Type to search, or jump to a section.' : all.length > MAX ? `Showing the first ${MAX} of ${all.length}. Add a word to narrow it.` : plural(all.length, 'result');
    mark(0);
  }
  input.addEventListener('input', draw);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) mark((at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length, true); }
    if (e.key === 'Enter') { e.preventDefault(); go(at); }
  });
  close.addEventListener('click', () => box.close());
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  const show = () => { if (box.open) return; const d = $('#dossier'); if (d.open) d.close(); input.value = ''; box.showModal(); draw(); input.focus(); };
  open.addEventListener('click', show);
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); show(); } });
  if (/Mac|iPhone|iPad/.test(navigator.platform)) $('kbd', open).textContent = '⌘K';
  open.hidden = false;
}
