// Interactive views: findings explorer, connections map, claims and rumors.
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
const fmt = (n) => n.toLocaleString('en-US');
const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;

// Columns by year. Each column is a button when onPick is given.
function yearColumns(el, counts, { label, picked, onPick }) {
  const years = [...counts.keys()].sort((a, b) => a - b);
  const max = Math.max(1, ...counts.values());
  return el('div', { class: `years${onPick ? '' : ' compact'}`, role: 'group', 'aria-label': label }, years.map((y) => {
    const n = counts.get(y);
    const bar = el('span', { class: 'years-bar', style: `height:${n ? Math.max(3, (n / max) * 100) : 0}%` });
    const kids = [el('span', { class: 'years-n', text: n ? fmt(n) : '' }), el('span', { class: 'years-plot' }, bar), el('span', { class: 'years-y', text: `’${String(y).slice(2)}` })];
    const title = `${y}: ${fmt(n)}`;
    const cls = `years-col${y % 5 ? '' : ' tick'}${n === max ? ' peak' : ''}`;
    if (!onPick) return el('div', { class: cls, title, 'aria-label': title, role: 'img' }, kids);
    const b = el('button', { type: 'button', class: cls, title, 'aria-label': title, 'aria-pressed': String(picked === y), disabled: !n }, kids);
    b.addEventListener('click', () => onPick(picked === y ? null : y));
    return b;
  }));
}
const fillYears = (counts) => {
  const ks = [...counts.keys()]; if (!ks.length) return counts;
  const out = new Map();
  for (let y = Math.min(...ks); y <= Math.max(...ks); y++) out.set(y, counts.get(y) || 0);
  return out;
};

const KINDS = [
  ['email', 'Emails and messages', /email|text message|phone message/i],
  ['court', 'Court and testimony', /court|deposition|transcript|legal|witness/i],
  ['money', 'Money and property', /bank|fincen|will|trust|property|contract|agreement|currency/i],
  ['travel', 'Travel and calendars', /flight|pilot|calendar|travel|event|invitation/i],
];
const kindOf = (k) => (KINDS.find((x) => x[2].test(k || '')) || ['other'])[0];

export function initExplorer({ $, el, PEOPLE, READS, readItem, openDossier, openTopic }) {
  if (!READS) return;
  const names = new Map(PEOPLE.map((p) => [p.id, p.name]));
  // The same document can be a finding for several people or topics, so merge identical ones.
  const seen = new Map();
  const add = (item, tag) => {
    const key = `${item.doc}|${item.summary}`;
    if (!seen.has(key)) seen.set(key, { ...item, tags: [], group: kindOf(item.kind), year: +(/^(19|20)\d\d/.exec(item.date || '') || [])[0] || null });
    seen.get(key).tags.push(tag);
  };
  for (const [id, r] of Object.entries(READS.people)) if (names.has(id)) r.items.forEach((i) => add(i, { type: 'person', id, label: names.get(id) }));
  READS.topics.forEach((t) => t.items.forEach((i) => add(i, { type: 'topic', id: t.id, label: t.title })));
  const all = [...seen.values()];
  all.forEach((i) => { i.text = [i.summary, i.quote, i.note, i.from, i.to, i.doc, i.kind, ...i.tags.map((t) => t.label)].join(' ').toLowerCase(); });

  const PAGE = 12;
  const f = { q: '', about: '', kind: '', year: null, sort: 'old', shown: PAGE };
  const option = (v, t) => el('option', { value: v, text: t });
  const people = Object.keys(READS.people).filter((id) => names.has(id)).sort((a, b) => names.get(a).localeCompare(names.get(b)));
  const q = el('input', { type: 'search', placeholder: 'Search summaries and quotes', 'aria-label': 'Search findings' });
  const about = el('select', { 'aria-label': 'Person or topic' }, option('', 'Any person or topic'),
    el('optgroup', { label: 'Topics' }, READS.topics.map((t) => option(`topic:${t.id}`, t.title))),
    el('optgroup', { label: 'People' }, people.map((id) => option(`person:${id}`, names.get(id)))));
  const kind = el('select', { 'aria-label': 'Kind of document' }, option('', 'Any kind of document'), ...KINDS.map(([v, t]) => option(v, t)), option('other', 'Everything else'));
  const sort = el('select', { 'aria-label': 'Order' }, option('old', 'Oldest first'), option('new', 'Newest first'));
  const reset = el('button', { type: 'button', text: 'Clear filters' });
  $('#explore-tools').replaceChildren(q, about, kind, sort, reset);
  const words = () => f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const passes = (i, skipYear) => words().every((w) => i.text.includes(w))
    && (!f.about || i.tags.some((t) => `${t.type}:${t.id}` === f.about))
    && (!f.kind || i.group === f.kind) && (skipYear || !f.year || i.year === f.year);

  function draw() {
    const base = all.filter((i) => passes(i, true));
    const counts = new Map();
    all.forEach((i) => { if (i.year) counts.set(i.year, 0); });
    base.forEach((i) => { if (i.year) counts.set(i.year, counts.get(i.year) + 1); });
    const refocus = document.activeElement && document.activeElement.closest && document.activeElement.closest('#explore-years') ? document.activeElement.title.slice(0, 4) : null;
    $('#explore-years').replaceChildren(yearColumns(el, fillYears(counts), { label: 'Findings by year. Choose a year to filter.', picked: f.year, onPick: (y) => { f.year = y; f.shown = PAGE; draw(); } }));
    if (refocus) { const b = $(`#explore-years button[title^="${refocus}"]`); if (b) b.focus(); }
    const dir = f.sort === 'old' ? 1 : -1;
    const list = base.filter((i) => passes(i)).sort((a, b) => (!a.year - !b.year) || dir * String(a.date).localeCompare(String(b.date)));
    const undated = list.filter((i) => !i.year).length;
    $('#explore-count').textContent = list.length ? `${plural(list.length, 'finding')}${f.year ? ` from ${f.year}` : ''}${undated ? `, ${undated} with no date` : ''}` : 'No findings match. Clear a filter or try another word.';
    $('#explore-list').replaceChildren(...list.slice(0, f.shown).map((i) => {
      const card = readItem(i);
      card.append(el('p', { class: 'chips' }, i.tags.map((t) => {
        const b = el('button', { type: 'button', class: 'chip', 'aria-haspopup': 'dialog', text: t.label });
        b.addEventListener('click', () => (t.type === 'person' ? openDossier(t.id) : openTopic(t.id)));
        return b;
      })));
      return card;
    }));
    const more = $('#explore-more');
    more.hidden = list.length <= f.shown;
    more.textContent = `Show ${Math.min(PAGE, list.length - f.shown)} more`;
  }
  const change = (k, v) => { f[k] = v; f.shown = PAGE; draw(); };
  q.addEventListener('input', () => change('q', q.value));
  about.addEventListener('change', () => change('about', about.value));
  kind.addEventListener('change', () => change('kind', kind.value));
  sort.addEventListener('change', () => change('sort', sort.value));
  reset.addEventListener('click', () => { q.value = about.value = kind.value = ''; Object.assign(f, { q: '', about: '', kind: '', year: null, shown: PAGE }); draw(); });
  $('#explore-more').addEventListener('click', () => { const at = f.shown; f.shown += PAGE; draw(); const c = $('#explore-list').children[at]; if (c) { c.tabIndex = -1; c.focus({ preventScroll: true }); } });
  $('#explore').hidden = false;
  draw();
}

export function initConnections({ $, el, PEOPLE, NET, openDossier }) {
  if (!NET) return;
  const people = PEOPLE.filter((p) => NET.emails[p.id]);
  const name = new Map(people.map((p) => [p.id, p.name]));
  const links = NET.links.filter(([a, b]) => name.has(a) && name.has(b));
  const last = (id) => name.get(id).replace(/,.*/, '').replace(/\s*\(.*\)/, '').trim().split(/\s+/).at(-1);
  const shortName = new Map(people.map((p) => [p.id, p.id === 'andrew' ? 'Andrew' : p.id === 'mette_marit' ? 'Mette-Marit' : last(p.id)]));
  let picked = 'maxwell', min = 10;

  const S = 760, C = S / 2, R = 245;
  const ring = [...people].sort((a, b) => shortName.get(a.id).localeCompare(shortName.get(b.id)));
  const pos = new Map(ring.map((p, i) => { const t = (i / ring.length) * 2 * Math.PI - Math.PI / 2; return [p.id, { t, x: C + R * Math.cos(t), y: C + R * Math.sin(t) }]; }));
  const maxE = Math.max(...Object.values(NET.emails));
  const lineEls = links.map(([a, b, n]) => {
    const A = pos.get(a), B = pos.get(b);
    const path = svg('path', { d: `M${A.x} ${A.y}Q${C} ${C} ${B.x} ${B.y}`, class: 'net-link', 'stroke-width': (1 + Math.log10(n) * 1.6).toFixed(2) });
    path.append(svg('title', {}, `${name.get(a)} and ${name.get(b)}: ${plural(n, 'shared email')}`));
    return { a, b, n, path };
  });
  const nodeEls = ring.map((p) => {
    const { t, x, y } = pos.get(p.id);
    const r = 5 + 9 * (Math.log(NET.emails[p.id] + 1) / Math.log(maxE + 1));
    const flip = Math.cos(t) < -0.001, deg = (t * 180) / Math.PI;
    const label = svg('text', { x: 20, y: 5, transform: `translate(${x} ${y}) rotate(${deg})` }, shortName.get(p.id));
    if (flip) { label.setAttribute('transform', `translate(${x} ${y}) rotate(${deg + 180})`); label.setAttribute('x', -20); label.setAttribute('text-anchor', 'end'); }
    const g = svg('g', { class: 'net-node', tabindex: 0, role: 'button', 'aria-label': `${p.name}, ${plural(NET.emails[p.id], 'email')}` },
      svg('circle', { cx: x, cy: y, r: 20, class: 'net-hit' }), svg('circle', { cx: x, cy: y, r: r.toFixed(1), class: 'net-dot' }), label);
    g.addEventListener('click', () => pick(p.id));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(p.id); } });
    return { id: p.id, g };
  });
  $('#net-map').replaceChildren(svg('svg', { viewBox: `0 0 ${S} ${S}`, role: 'group', 'aria-label': 'People arranged in a circle. Lines join two names that appear in the same emails.' },
    svg('g', {}, ...lineEls.map((l) => l.path)), svg('g', {}, ...nodeEls.map((n) => n.g))));

  const select = el('select', { id: 'net-person' }, [...people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => el('option', { value: p.id, text: p.name })));
  const STEPS = [3, 5, 10, 25, 50, 100];
  const range = el('input', { type: 'range', id: 'net-min', min: 0, max: STEPS.length - 1, step: 1, value: STEPS.indexOf(min) });
  const rangeText = el('output', { for: 'net-min' });
  $('#net-tools').replaceChildren(el('label', {}, 'Person ', select), el('label', {}, 'Fewest shared emails ', range, ' ', rangeText));
  select.addEventListener('change', () => pick(select.value));
  range.addEventListener('input', () => { min = STEPS[range.value]; draw(); });
  function pick(id) { picked = id; select.value = id; draw(); }

  function draw() {
    rangeText.textContent = min; range.setAttribute('aria-valuetext', String(min));
    const near = new Set([picked]);
    lineEls.forEach((l) => {
      const mine = l.a === picked || l.b === picked, on = l.n >= min;
      if (mine && on) { near.add(l.a); near.add(l.b); }
      l.path.setAttribute('class', `net-link${on ? '' : ' off'}${mine && on ? ' on' : ''}`);
      if (mine && on) l.path.parentNode.append(l.path);
    });
    nodeEls.forEach((n) => { n.g.setAttribute('class', `net-node${n.id === picked ? ' picked' : near.has(n.id) ? ' near' : ''}`); n.g.setAttribute('aria-pressed', String(n.id === picked)); });
    const rows = lineEls.filter((l) => (l.a === picked || l.b === picked) && l.n >= min).map((l) => ({ id: l.a === picked ? l.b : l.a, n: l.n })).sort((a, b) => b.n - a.n);
    const max = rows.length ? rows[0].n : 1;
    const years = fillYears(new Map(Object.entries(NET.years[picked] || {}).map(([y, n]) => [+y, n])));
    const open = el('button', { type: 'button', 'aria-haspopup': 'dialog', text: 'Open the dossier' });
    open.addEventListener('click', () => openDossier(picked));
    $('#net-panel').replaceChildren(...[
      el('h3', { text: name.get(picked) }),
      el('p', { class: 'asof', text: `Named in ${plural(NET.emails[picked], 'email')}.` }), open,
      el('h4', { text: 'Emails that also name' }),
      rows.length ? el('ol', { class: 'net-rows' }, rows.map((r) => {
        const b = el('button', { type: 'button', class: 'net-row' }, el('span', { text: name.get(r.id) }), el('span', { class: 'net-n', text: fmt(r.n) }), el('span', { class: 'net-bar', style: `width:${(r.n / max) * 100}%` }));
        b.addEventListener('click', () => pick(r.id));
        return el('li', {}, b);
      })) : el('p', { text: 'No one, at this setting. Lower the number to see weaker links.' }),
      years.size ? el('h4', { text: 'Emails by year' }) : null,
      years.size ? yearColumns(el, years, { label: `Emails naming ${name.get(picked)}, by year` }) : null].filter(Boolean));
  }
  $('#net-method').textContent = NET.method;
  $('#connections').hidden = false;
  pick(picked);
}

const STATUS = { false: 'False', unproven: 'Unproven', partly: 'Partly true', documented: 'Documented' };
export function initClaims({ $, el, PEOPLE, CLAIMS, docLink, safeUrl, openDossier }) {
  if (!CLAIMS) return;
  const names = new Map(PEOPLE.map((p) => [p.id, p.name]));
  let status = '', q = '';
  const count = (s) => CLAIMS.claims.filter((c) => !s || c.status === s).length;
  const buttons = [['', 'All'], ...Object.entries(STATUS)].map(([s, t]) => el('button', { type: 'button', 'data-s': s, 'aria-pressed': String(s === status), text: `${t} ${count(s)}` }));
  const search = el('input', { type: 'search', placeholder: 'Search claims', 'aria-label': 'Search claims' });
  $('#claims-tools').replaceChildren(...buttons, search);
  const cards = CLAIMS.claims.map((c) => {
    const node = el('details', { class: 'claim', id: `claim-${c.id}` },
      el('summary', {}, el('span', { class: `verdict v-${c.status}`, text: STATUS[c.status] }), el('span', { class: 'claim-title', text: c.title }), el('span', { class: 'claim-topic', text: c.topic })),
      el('div', { class: 'claim-body' },
        el('h4', { text: 'What people say' }), el('p', { text: c.claim }),
        el('h4', { text: 'What can be checked' }), el('ul', {}, c.shows.map((t) => el('li', { text: t }))),
        c.gap ? [el('h4', { text: 'What is still open' }), el('p', { text: c.gap })] : null,
        el('h4', { text: 'Sources' }), el('ul', { class: 'plain' }, c.sources.map((s) => el('li', {}, safeUrl(s.url) ? el('a', { href: s.url, rel: 'noopener', text: s.title }) : s.title, el('small', { text: s.outlet || (s.doc ? 'Document in the published files' : '') })))),
        c.people.length ? el('p', { class: 'chips' }, c.people.filter((id) => names.has(id)).map((id) => {
          const b = el('button', { type: 'button', class: 'chip', 'aria-haspopup': 'dialog', text: names.get(id) });
          b.addEventListener('click', () => openDossier(id)); return b;
        })) : null,
        el('p', { class: 'asof' }, el('a', { href: `#claim-${c.id}`, text: 'Link to this claim' }))));
    return { c, node, text: [c.title, c.claim, c.topic, c.gap, ...c.shows].join(' ').toLowerCase() };
  });
  $('#claims-list').replaceChildren(...cards.map((x) => x.node));
  const empty = $('#claims-empty');
  function draw() {
    let n = 0;
    cards.forEach((x) => { const on = (!status || x.c.status === status) && q.split(/\s+/).every((w) => x.text.includes(w)); x.node.hidden = !on; n += on; });
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === status)));
    empty.hidden = n > 0;
  }
  buttons.forEach((b) => b.addEventListener('click', () => { status = b.dataset.s; draw(); }));
  search.addEventListener('input', () => { q = search.value.trim().toLowerCase(); draw(); });
  $('#claims-method').textContent = CLAIMS.method;
  $('#claims').hidden = false;
  const fromHash = () => {
    const x = cards.find((y) => `#claim-${y.c.id}` === location.hash); if (!x) return;
    status = ''; q = ''; search.value = ''; draw(); x.node.open = true; x.node.scrollIntoView();
  };
  window.addEventListener('hashchange', fromHash);
  fromHash();
}
