// OWL records index: renders people, timeline, sources and document findings from /data.
import { initExplorer, initConnections } from './explore.js?v=20261222h';
import { initArchive, initPalette } from './archive.js?v=20261222h';
import { initClaims } from './claims.js?v=20261222h';
import { initOverview } from './overview.js?v=20261222h';
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
};
const getJSON = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(p); return r.json(); };
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : null);
const DOC_BASE = 'https://www.justice.gov/epstein';

const GROUPS = [
  ['all', 'Everyone', () => true],
  ['core', 'Principals', (p) => p.tags.some((t) => ['principal', 'convicted', 'co-conspirator'].includes(t))],
  ['staff', 'Staff and household', (p) => p.tags.some((t) => ['staff', 'ex-girlfriend', 'beneficiary', 'witness'].includes(t))],
  ['law', 'Lawyers and prosecutors', (p) => p.tags.some((t) => ['defense_team', 'prosecutor', 'npa_signatory', 'npa_negotiator'].includes(t))],
  ['contacts', 'Contacts', (p) => p.tags.includes('associate') || p.tags.includes('mentioned')],
  ['updated', 'Updated in 2026', (p) => (p['2026_revelations'] || []).length > 0],
];

const initials = (name) => {
  const parts = String(name || '').replace(/,.*$/, '').replace(/\b(Prince|Crown|Princess|Sir|Lord)\b/gi, '').trim().split(/\s+/).filter(Boolean);
  return parts.length ? (parts[0][0] + (parts.length > 1 ? parts.at(-1)[0] : '')).toUpperCase() : '?';
};
const portrait = (p, eager) => {
  const fallback = () => el('div', { class: 'initials', role: 'img', 'aria-label': `No freely licensed photo of ${p.name}`, text: initials(p.name) });
  if (!p.photo) return fallback();
  const img = el('img', { src: p.photo, alt: p.name, loading: eager ? 'eager' : 'lazy', decoding: 'async' });
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
};
const statusTag = (p) => {
  if (p.tags.includes('convicted')) return el('span', { class: 'tag court', text: `Convicted, ${p.sentence || 'sentenced'}` });
  if (/deceased/i.test(p.status)) return el('span', { class: 'tag died', text: 'Deceased' });
  return null;
};

let PEOPLE = [], group = 'all', query = '', FIND = null, READS = null;

function renderPeople() {
  const test = GROUPS.find((g) => g[0] === group)[2];
  const q = query.trim().toLowerCase();
  const list = PEOPLE.filter((p) => test(p) && (!q || `${p.name} ${p.role}`.toLowerCase().includes(q)));
  const grid = $('#people-grid');
  grid.replaceChildren(...list.map((p, i) => el('li', {},
    el('button', { class: 'person', type: 'button', 'data-id': p.id, 'aria-haspopup': 'dialog' },
      el('div', { class: 'frame' }, portrait(p, i < 6)),
      el('b', { text: p.name }), el('small', { text: p.role }), statusTag(p)))));
  if (!list.length) grid.append(el('li', { class: 'empty', text: 'No one matches. Clear the search or choose Everyone.' }));
}

function section(title, kids) { return kids && kids.length ? [el('h3', { text: title }), ...kids] : []; }
function listOf(items) { return [el('ul', {}, items.map((t) => el('li', { text: typeof t === 'string' ? t : JSON.stringify(t) })))]; }

// One checked finding: what it is, what it says, the quote, and the DOJ original.
const docLink = (id, url) => (safeUrl(url) ? el('a', { class: 'id', href: url, rel: 'noopener', text: id }) : el('span', { class: 'id', text: id }));
function readItem(i) {
  const who = [i.from && `From ${i.from}`, i.to && `to ${i.to}`].filter(Boolean).join(' ');
  return el('article', { class: 'read' },
    el('p', { class: 'read-meta' }, el('time', { text: i.date || 'No date shown' }), ` ${i.kind || 'document'}`, who ? `. ${who.charAt(0).toUpperCase()}${who.slice(1)}` : ''),
    el('p', { text: i.summary }),
    i.quote ? el('blockquote', { text: `“${i.quote}”` }) : null,
    i.note ? el('p', { class: 'read-note', text: i.note }) : null,
    el('p', { class: 'read-doc' }, docLink(i.doc, i.url)));
}
function readsBody(r) {
  const n = r.items.length;
  return [
    r.overview ? el('p', { text: r.overview }) : null,
    el('p', { class: 'asof', text: `${n} finding${n === 1 ? '' : 's'} from a sample of ${r.docs_read} documents. OWL used AI to prepare the summaries and software to compare each excerpt with the scanned text. The sample may omit relevant material.${r.held ? ` ${r.held} more ${r.held === 1 ? 'is' : 'are'} held for human review.` : ''}` }),
    ...r.items.map(readItem),
    r.caveats ? el('p', { class: 'read-note', text: `Scope of the sample. ${r.caveats}` }) : null,
  ].filter(Boolean);
}
function showDialog(...kids) {
  const d = $('#dossier');
  d.replaceChildren(el('button', { class: 'close', type: 'button', text: 'Close' }), ...kids);
  $('.close', d).addEventListener('click', () => d.close());
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
function openTopic(id) {
  const t = READS && READS.topics.find((x) => x.id === id); if (!t) return;
  showDialog(el('div', { class: 'dos dos-topic' }, el('div', {}, el('h2', { id: 'dos-name', text: t.title }), ...readsBody(t))));
}
function openFinding(i) {
  showDialog(el('div', { class: 'dos dos-topic' }, el('div', {}, el('h2', { id: 'dos-name', text: 'Finding' }), readItem(i),
    el('p', { class: 'chips' }, i.tags.map((t) => {
      const b = el('button', { type: 'button', class: 'chip', text: t.label });
      b.addEventListener('click', () => (t.type === 'person' ? openDossier(t.id) : openTopic(t.id)));
      return b;
    })))));
}
function renderTopics() {
  if (!READS || !READS.topics.length) return;
  $('#topics').hidden = false;
  $('#topics-method').textContent = READS.method;
  $('#topic-grid').replaceChildren(...READS.topics.map((t) => el('article', { class: 'finding' },
    el('h3', { text: t.title }), el('p', { class: 'docs', text: `${t.docs_read} documents read${t.held ? `, ${t.held} finding${t.held === 1 ? '' : 's'} held for human review` : ''}` }),
    t.overview ? el('p', { text: t.overview }) : null,
    el('button', { type: 'button', 'data-topic': t.id, 'aria-haspopup': 'dialog', 'aria-label': `Read ${t.items.length} findings: ${t.title}`, text: `Read ${t.items.length} findings` }))));
  $('#topic-grid').addEventListener('click', (e) => { const b = e.target.closest('[data-topic]'); if (b) openTopic(b.dataset.topic); });
}

function openDossier(id) {
  const p = PEOPLE.find((x) => x.id === id); if (!p) return;
  history.replaceState(null, '', `#person-${p.id}`);
  const quotes = (p.key_evidence || []).map((q) => el('blockquote', {}, el('div', { text: `“${q.quote}”` }),
    el('footer', {}, q.source || '', q.document_id ? ' ' : null, q.document_id ? docLink(q.document_id, q.url) : null),
    q.note ? el('footer', { text: q.note }) : null));
  const fileNotes = (p.file_notes || []).map((f) => el('li', {}, f.text, ' ', docLink(f.document_id, f.backup_url),
    el('small', { text: [f.source, f.significance].filter(Boolean).join('. ') })));
  const reads = READS && READS.people[p.id];
  const earlier = p['2026_revelations'] || p.key_facts;
  const docs = (p.key_documents || []).map((k) => el('li', {}, el('span', { class: 'id', text: k.id }), ` ${k.title || ''}`));
  const c = FIND && FIND.people && FIND.people[p.id];
  const corpus = c ? [el('p', {}, `${c.documents.toLocaleString('en-US')} indexed documents contain this name in machine-readable text`, c.pages ? ` (${c.pages.toLocaleString('en-US')} pages).` : '.', ' The frequency of references alone supports no inference of misconduct.'),
    c.share_2009_on != null ? el('p', { text: `Of ${c.dated_emails.toLocaleString('en-US')} dated emails that mention the name, ${c.share_2009_on}% date from 2009 or later. The largest annual count occurs in ${c.peak_year}. The index contains relatively few emails dated before 2009.` }) : null,
    c.samples && c.samples.length ? el('p', {}, 'OWL has not individually reviewed the following records with the highest reference counts. ', ...c.samples.flatMap((s, i) => [i ? ', ' : '', el('span', { class: 'id', text: s })])) : null] : [];
  const caution = p.tags.includes('convicted') ? null
    : el('p', { class: 'caution', text: p.id === 'epstein'
        ? 'Epstein pleaded guilty to two Florida state offenses in 2008. His death in 2019 preceded trial on the separate federal indictment.'
        : 'This profile is limited to the materials identified below. A reference in a contact list, filing or news report alone does not establish participation in an offense.' });
  showDialog(el('div', { class: 'dos' },
      el('div', {}, el('div', { class: 'frame' }, portrait(p, true)),
        p.photo ? el('p', { class: 'credit' }, 'Photo: ', safeUrl(p.photo_source) ? el('a', { href: p.photo_source, rel: 'noopener', text: 'Wikimedia Commons' }) : 'Wikimedia Commons') : el('p', { class: 'credit', text: 'No freely licensed photo found.' })),
      el('div', {},
        el('h2', { id: 'dos-name', text: p.name }),
        el('p', { class: 'role', text: [p.role, /deceased/i.test(p.status) ? 'Deceased' : p.status].filter(Boolean).join(', ') }),
        statusTag(p), caution,
        ...section('Counts on which the jury returned guilty verdicts', p.charges_convicted && listOf(p.charges_convicted)),
        ...section('Role described in court records', p.role_in_enterprise && listOf(p.role_in_enterprise)),
        ...section('Selected documentary evidence', reads && readsBody(reads)),
        ...section('Prior research summaries', earlier && [el('p', { class: 'asof', text: 'These summaries draw on prior research and press accounts. Where no document identifier appears, OWL has not matched the entry to a specific record.' }), ...listOf(earlier)]),
        ...section('Context', [p.context, p.notes].filter(Boolean).map((t) => el('p', { text: t }))),
        ...section('Excerpts from the record', quotes),
        ...section('Analysis of individual records', fileNotes.length ? [el('p', { class: 'asof', text: "The following entries paraphrase the cited records and state OWL’s assessment of their significance." }), el('ul', { class: 'file-notes' }, fileNotes)] : null),
        ...section('Key documents', docs.length ? [el('ul', {}, docs)] : null),
        ...section('References in the full-text index', corpus.filter(Boolean)))));
}

function renderLedger(s) {
  const src = new Map([...s.official_sources, ...s.credible_reporting, ...(s.external_sources || [])].map((x) => [x.id, x]));
  const rows = s.release_timeline.map((e, i) => {
    const so = src.get(e.source_id), url = so && safeUrl(so.url);
    return el('li', { class: i < 6 ? 'new' : null, hidden: i >= 12 },
      el('time', { text: e.date }), el('div', {}, el('p', { text: e.event })),
      el('div', { class: 'src' }, `${e.confidence || 'unlabelled'}. `, url ? el('a', { href: url, rel: 'noopener', text: so.outlet || so.agency || so.title || 'Source' }) : ''));
  });
  $('#ledger').replaceChildren(...rows);
  const more = $('#ledger-more');
  if (rows.length > 12) { more.hidden = false; more.addEventListener('click', () => { rows.forEach((r) => (r.hidden = false)); more.hidden = true; }); }
  const item = (x, sub) => el('li', {}, safeUrl(x.url) ? el('a', { href: x.url, rel: 'noopener', text: x.title }) : x.title, el('small', { text: sub }));
  const official = s.official_sources.filter(x => safeUrl(x.url) && new URL(x.url).hostname.endsWith('.gov'));
  const thirdParty = [...s.official_sources.filter(x => !official.includes(x)), ...(s.external_sources || [])];
  $('#src-official').replaceChildren(...official.map((x) => item(x, x.agency || x.source_type || '')));
  $('#src-reporting').replaceChildren(...s.credible_reporting.map((x) => item(x, [x.outlet, x.published].filter(Boolean).join(', '))));
  $('#src-external').replaceChildren(...thirdParty.map((x) => item(x, x.main_caution || x.source_type || '')));
}

function renderFindings(f) {
  if (!f || !f.findings || !f.findings.length) return;
  $('#documents').hidden = false;
  $('#documents-lede').textContent = f.lede || '';
  $('#documents-method').textContent = f.method || '';
  $('#findings').replaceChildren(...f.findings.map((x) => el('article', { class: 'finding' },
    el('h3', { text: x.title }), el('p', { text: x.text }),
    x.documents && x.documents.length ? el('p', { class: 'docs' }, 'Documents: ', ...x.documents.flatMap((d, i) => [i ? ', ' : '', el('span', { class: 'id', text: d })])) : null,
    x.caution ? el('p', { class: 'caution', text: x.caution }) : null)));
  if (f.people) {
    const rows = PEOPLE.filter((p) => f.people[p.id]).sort((a, b) => f.people[b.id].documents - f.people[a.id].documents);
    const t = $('#counts'); t.hidden = false;
    t.replaceChildren(el('caption', { class: 'asof', text: 'The table reports indexed documents and pages containing each search term. A match alone supports no inference about conduct.' }),
      el('thead', {}, el('tr', {}, el('th', { text: 'Name' }), el('th', { text: 'Documents' }), el('th', { text: 'Pages' }), el('th', { text: 'Search used' }))),
      el('tbody', {}, rows.map((p) => { const c = f.people[p.id]; return el('tr', {}, el('td', { text: p.name }), el('td', { class: 'n', text: c.documents.toLocaleString('en-US') }), el('td', { class: 'n', text: (c.pages ?? '').toLocaleString('en-US') }), el('td', { class: 'id', text: c.query || '' })); })));
  }
}

async function main() {
  const [pd, si] = await Promise.all([getJSON('data/persons-database.json'), getJSON('data/source-index.json?v=20261222h')]);
  [FIND, READS] = await Promise.all(['data/corpus-findings.json?v=20261222h', 'data/document-reads.json?v=20261222h'].map((u) => getJSON(u).catch(() => null)));
  PEOPLE = pd.persons;
  const filters = $('#filters');
  filters.append(...GROUPS.map(([id, label, test]) => el('button', { type: 'button', 'data-g': id, 'aria-pressed': String(id === group), text: `${label} ${PEOPLE.filter(test).length}` })),
    el('input', { type: 'search', placeholder: 'Search by name or role', 'aria-label': 'Search people' }));
  filters.addEventListener('click', (e) => { const b = e.target.closest('button[data-g]'); if (!b) return; group = b.dataset.g; filters.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); renderPeople(); });
  $('input', filters).addEventListener('input', (e) => { query = e.target.value; renderPeople(); });
  $('#people-grid').addEventListener('click', (e) => { const b = e.target.closest('.person'); if (b) openDossier(b.dataset.id); });
  $('#dossier').addEventListener('click', (e) => { if (e.target.id === 'dossier') e.target.close(); });
  $('#dossier').addEventListener('close', () => { if (location.hash.startsWith('#person-')) history.replaceState(null, '', location.pathname + location.search); });
  renderPeople();
  const missing = PEOPLE.filter((p) => !p.photo).length;
  if (missing) { const n = $('#nophoto-note'); n.hidden = false; n.textContent = `${missing} profiles omit portraits because OWL could not locate a freely licensed photograph.`; }
  renderLedger(si);
  renderFindings(FIND);
  renderTopics();
  const [NET, CLAIMS, ARCHIVE, MILESTONES] = await Promise.all(['network', 'claims', 'archive', 'milestones'].map((n) => `data/${n}.json?v=20261222h`).map((u) => getJSON(u).catch(() => null)));
  const ctx = { $, el, PEOPLE, READS, NET, CLAIMS, ARCHIVE, MILESTONES, readItem, docLink, safeUrl, openDossier, openTopic, openFinding };
  const explorer = initExplorer(ctx);
  initArchive(ctx, explorer);
  const focusPair = initConnections(ctx, explorer);
  const filterClaims = initClaims(ctx);
  initOverview(ctx, explorer, filterClaims);
  initPalette(ctx, explorer);
  if (NET) {
    import('./globe.js?v=20261222h').then(({ initGlobe }) => initGlobe(ctx, focusPair)).catch(e => {
      console.warn('Network preview unavailable', e);
      $('#globe').hidden = true;
    });
  } else $('#globe').hidden = true;
  // Shared links: #person-gates opens that dossier.
  const openShared = () => { if (location.hash.startsWith('#person-')) openDossier(location.hash.slice(8)); };
  window.addEventListener('hashchange', openShared);
  openShared();
  // A section can be hidden while the initial data loads on a direct visit.
  const entry = document.getElementById(location.hash.slice(1));
  if (entry?.matches('main > section:not([hidden]), #compare') && !window.scrollY) {
    entry.scrollIntoView({ behavior: 'instant', block: 'start' });
  }
}
main().catch((e) => { console.error(e); $('#load-error').hidden = false; $('#load-error').textContent = 'The index failed to load. Try reloading the page.'; $('#people-grid').append(el('li', { class: 'empty', text: 'The data did not load. Reload the page to try again.' })); });
