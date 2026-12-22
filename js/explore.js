// Interactive views: findings explorer, connections map, claims and rumors.
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
export const fmt = (n) => n.toLocaleString('en-US');
export const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;

// Columns by year. With onPick, click one year, shift-click or drag to choose several; it gets [from, to] or null.
export const rangeText = ([a, b]) => (a === b ? `${a}` : `${a} to ${b}`);
export function yearColumns(el, counts, { label, range, onPick }) {
  const years = [...counts.keys()].sort((a, b) => a - b);
  const max = Math.max(1, ...counts.values());
  const inside = (y, r) => !!r && y >= r[0] && y <= r[1];
  const cols = years.map((y) => {
    const n = counts.get(y);
    const bar = el('span', { class: 'years-bar', style: `height:${n ? Math.max(3, (n / max) * 100) : 0}%` });
    const kids = [el('span', { class: 'years-n', text: n >= 10000 ? `${Math.round(n / 1000)}k` : n ? fmt(n) : '' }), el('span', { class: 'years-plot' }, bar), el('span', { class: 'years-y', text: `’${String(y).slice(2)}` })];
    const title = `${y}: ${fmt(n)}`;
    const cls = `years-col${y % 5 ? '' : ' tick'}${n === max ? ' peak' : ''}`;
    if (!onPick) return el('div', { class: cls, title, 'aria-label': title, role: 'img' }, kids);
    return el('button', { type: 'button', class: cls, title, 'aria-label': title, 'data-y': y, 'aria-pressed': String(inside(y, range)), 'aria-disabled': n ? null : 'true' }, kids);
  });
  const box = el('div', { class: `years${onPick ? ' pick' : ' compact'}${years.length > 20 ? ' many' : ''}`, role: 'group', 'aria-label': label }, cols);
  if (!onPick) return box;
  const colAt = (t) => t && t.closest && box.contains(t) ? t.closest('[data-y]') : null;
  box.addEventListener('click', (e) => {
    const c = colAt(e.target); if (!c || c.getAttribute('aria-disabled')) return;
    const y = +c.dataset.y;
    if (e.shiftKey && range) onPick([Math.min(range[0], y), Math.max(range[1], y)]);
    else onPick(range && range[0] === y && range[1] === y ? null : [y, y]);
  });
  box.addEventListener('pointerdown', (e) => {
    const c = colAt(e.target); if (!c || e.button) return;
    const from = +c.dataset.y; let to = from;
    const span = () => [Math.min(from, to), Math.max(from, to)];
    const move = (m) => {
      const over = colAt(document.elementFromPoint(m.clientX, box.getBoundingClientRect().bottom - 8)); if (!over) return;
      if (+over.dataset.y === to) return;
      to = +over.dataset.y; cols.forEach((x) => x.setAttribute('aria-pressed', String(inside(+x.dataset.y, span()))));
    };
    const stop = (up) => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', stop); document.removeEventListener('pointercancel', stop);
      if (to !== from) { if (up.type === 'pointerup') onPick(span()); else cols.forEach((x) => x.setAttribute('aria-pressed', String(inside(+x.dataset.y, range)))); }
    };
    if (c.hasPointerCapture && c.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId);
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', stop); document.addEventListener('pointercancel', stop);
  });
  return box;
}
export const fillYears = (counts) => {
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
  const f = { q: '', about: '', kind: '', range: null, sort: 'old', shown: PAGE };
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
    && (!f.kind || i.group === f.kind) && (skipYear || !f.range || (i.year >= f.range[0] && i.year <= f.range[1]));

  function draw() {
    const base = all.filter((i) => passes(i, true));
    const counts = new Map();
    all.forEach((i) => { if (i.year) counts.set(i.year, 0); });
    base.forEach((i) => { if (i.year) counts.set(i.year, counts.get(i.year) + 1); });
    const refocus = document.activeElement && document.activeElement.closest && document.activeElement.closest('#explore-years') ? document.activeElement.title.slice(0, 4) : null;
    $('#explore-years').replaceChildren(yearColumns(el, fillYears(counts), { label: 'Findings by year. Choose a year, or drag across several.', range: f.range, onPick: (r) => { f.range = r; f.shown = PAGE; draw(); } }));
    if (refocus) { const b = $(`#explore-years button[title^="${refocus}"]`); if (b) b.focus(); }
    const dir = f.sort === 'old' ? 1 : -1;
    const list = base.filter((i) => passes(i)).sort((a, b) => (!a.year - !b.year) || dir * String(a.date).localeCompare(String(b.date)));
    const undated = list.filter((i) => !i.year).length;
    $('#explore-count').textContent = list.length ? `${plural(list.length, 'finding')}${f.range ? ` from ${rangeText(f.range)}` : ''}${undated ? `, ${undated} with no date` : ''}` : 'No findings match. Clear a filter or try another word.';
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
  reset.addEventListener('click', () => { q.value = about.value = kind.value = ''; Object.assign(f, { q: '', about: '', kind: '', range: null, shown: PAGE }); draw(); });
  $('#explore-more').addEventListener('click', () => { const at = f.shown; f.shown += PAGE; draw(); const c = $('#explore-list').children[at]; if (c) { c.tabIndex = -1; c.focus({ preventScroll: true }); } });
  $('#explore').hidden = false;
  draw();
  return { items: all, show(range) { reset.click(); f.range = range; draw(); $('#explore').scrollIntoView(); } };
}

export function initConnections({ $, el, PEOPLE, NET, openDossier, readItem }, explorer) {
  if (!NET) return;
  const people = PEOPLE.filter((p) => NET.emails[p.id]);
  const name = new Map(people.map((p) => [p.id, p.name]));
  const links = NET.links.filter(([a, b]) => name.has(a) && name.has(b));
  const last = (id) => name.get(id).replace(/,.*/, '').replace(/\s*\(.*\)/, '').trim().split(/\s+/).at(-1);
  const shortName = new Map(people.map((p) => [p.id, p.id === 'andrew' ? 'Andrew' : p.id === 'mette_marit' ? 'Mette-Marit' : last(p.id)]));
  let picked = 'maxwell', year = null, view = 'circle', timer = null;
  // A single year has far fewer emails than the whole record, so each keeps its own threshold.
  const least = { all: 10, year: 3 };
  const min = () => (year ? least.year : least.all);

  const S = 760, C = S / 2, R = 245;
  const ring = [...people].sort((a, b) => shortName.get(a.id).localeCompare(shortName.get(b.id)));
  const pos = new Map(ring.map((p, i) => { const t = (i / ring.length) * 2 * Math.PI - Math.PI / 2; return [p.id, { t, x: C + R * Math.cos(t), y: C + R * Math.sin(t) }]; }));
  const maxE = Math.max(...Object.values(NET.emails));
  const lineEls = links.map(([a, b, n, byYear]) => {
    const A = pos.get(a), B = pos.get(b);
    const path = svg('path', { d: `M${A.x} ${A.y}Q${C} ${C} ${B.x} ${B.y}`, class: 'net-link' });
    const title = svg('title'); path.append(title);
    return { a, b, n, byYear: byYear || {}, path, title };
  });
  const nodeEls = ring.map((p) => {
    const { t, x, y } = pos.get(p.id);
    const flip = Math.cos(t) < -0.001, deg = (t * 180) / Math.PI;
    const label = svg('text', { x: 20, y: 5, transform: `translate(${x} ${y}) rotate(${deg})` }, shortName.get(p.id));
    if (flip) { label.setAttribute('transform', `translate(${x} ${y}) rotate(${deg + 180})`); label.setAttribute('x', -20); label.setAttribute('text-anchor', 'end'); }
    const g = svg('g', { class: 'net-node', tabindex: 0, role: 'button', 'aria-label': `${p.name}, ${plural(NET.emails[p.id], 'email')}` },
      svg('circle', { cx: x, cy: y, r: 20, class: 'net-hit' }), svg('circle', { cx: x, cy: y, r: 5, class: 'net-dot' }), label);
    g.addEventListener('click', () => pick(p.id));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(p.id); } });
    return { id: p.id, g };
  });
  const now = (l) => (year ? l.byYear[year] || 0 : l.n);
  const emailsOf = (id) => (year ? (NET.years[id] || {})[year] || 0 : NET.emails[id]);
  const pair = new Map(lineEls.flatMap((l) => [[`${l.a}|${l.b}`, l], [`${l.b}|${l.a}`, l]]));
  const circle = svg('svg', { viewBox: `0 0 ${S} ${S}`, role: 'group', 'aria-label': 'People arranged in a circle. Lines join two names that appear in the same emails.' },
    svg('g', {}, ...lineEls.map((l) => l.path)), svg('g', {}, ...nodeEls.map((n) => n.g)));

  // Grid view: one row and one column per person, darker where they share more emails.
  const order = [...people].sort((a, b) => NET.emails[b.id] - NET.emails[a.id]), CELL = 17, PAD = 112, G = PAD + CELL * order.length;
  const cells = [], heads = [];
  const grid = svg('svg', { viewBox: `0 0 ${G + 2} ${G + 2}`, class: 'grid', role: 'group', 'aria-label': 'Grid of shared emails. The list beside it gives the same numbers.' });
  order.forEach((p, i) => {
    const at = PAD + CELL * i + CELL / 2 + 4;
    const row = svg('text', { x: PAD - 6, y: at, 'text-anchor': 'end' }, shortName.get(p.id)), col = svg('text', { transform: `translate(${at} ${PAD - 6}) rotate(-90)` }, shortName.get(p.id));
    [row, col].forEach((t) => { t.addEventListener('click', () => pick(p.id)); heads.push({ id: p.id, t }); grid.append(t); });
    order.forEach((o, j) => {
      const l = pair.get(`${p.id}|${o.id}`);
      const c = svg('rect', { x: PAD + CELL * j + 1, y: PAD + CELL * i + 1, width: CELL - 2, height: CELL - 2, class: p === o ? 'cell self' : l ? 'cell' : 'cell none' });
      if (l) { const title = svg('title'); c.append(title); c.addEventListener('click', () => { compare(p.id, o.id); $('#compare').scrollIntoView(); }); cells.push({ a: p.id, b: o.id, l, c, title }); }
      grid.append(c);
    });
  });
  $('#net-map').replaceChildren(circle, grid);

  const select = el('select', { id: 'net-person' }, [...people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => el('option', { value: p.id, text: p.name })));
  const STEPS = [1, 3, 5, 10, 25, 50, 100];
  const range = el('input', { type: 'range', id: 'net-min', min: 0, max: STEPS.length - 1, step: 1 });
  const minText = el('output', { for: 'net-min' });
  const views = [['circle', 'Circle'], ['grid', 'Grid']].map(([v, t]) => { const b = el('button', { type: 'button', class: 'net-view', text: t }); b.addEventListener('click', () => { view = v; draw(); }); return { v, b }; });
  $('#net-tools').replaceChildren(el('label', {}, 'Person ', select), el('label', {}, 'Fewest shared emails ', range, ' ', minText), ...views.map((x) => x.b));
  const busy = [...new Set(links.flatMap((l) => Object.keys(l[3] || {}).map(Number)))].sort((a, b) => a - b);
  const allYears = el('button', { type: 'button', text: 'All years' }), play = el('button', { type: 'button' });
  const slide = el('input', { type: 'range', id: 'net-year', min: busy[0], max: busy.at(-1), step: 1, value: 2012 }), yearText = el('output', { for: 'net-year' });
  $('#net-time').replaceChildren(allYears, play, el('label', {}, 'Year ', slide, ' ', yearText));
  const halt = () => { clearInterval(timer); timer = null; };
  const setYear = (y) => { year = y; if (y) slide.value = y; draw(); };
  allYears.addEventListener('click', () => { halt(); setYear(null); });
  slide.addEventListener('input', () => { halt(); setYear(+slide.value); });
  play.addEventListener('click', () => {
    if (timer) { halt(); draw(); return; }
    const next = () => { const y = busy.find((b) => b > (year || 0)); if (y) setYear(y); else { halt(); draw(); } };
    if (year === busy.at(-1)) year = null;
    timer = setInterval(next, 1300); next();
  });
  select.addEventListener('change', () => pick(select.value));
  range.addEventListener('input', () => { least[year ? 'year' : 'all'] = STEPS[range.value]; draw(); });
  function pick(id) { picked = id; select.value = id; draw(); }

  function draw() {
    minText.textContent = min(); range.value = STEPS.indexOf(min()); range.setAttribute('aria-valuetext', String(min()));
    yearText.textContent = year || 'All'; slide.setAttribute('aria-valuetext', year ? String(year) : 'All years'); allYears.setAttribute('aria-pressed', String(!year));
    play.textContent = timer ? 'Pause' : 'Play the years';
    views.forEach((x) => x.b.setAttribute('aria-pressed', String(x.v === view)));
    circle.style.display = view === 'circle' ? '' : 'none'; grid.style.display = view === 'grid' ? '' : 'none';
    $('#net-panel').setAttribute('aria-live', timer ? 'off' : 'polite');
    const top = Math.max(1, ...lineEls.map(now));
    cells.forEach(({ a, b, l, c, title }) => {
      const n = now(l);
      c.style.fillOpacity = n >= min() ? (0.12 + 0.88 * (Math.log(n + 1) / Math.log(top + 1))).toFixed(2) : 0;
      title.textContent = `${name.get(a)} and ${name.get(b)}: ${plural(n, 'shared email')}`;
      c.setAttribute('class', `cell${a === picked || b === picked ? ' mine' : ''}`);
    });
    heads.forEach((h) => h.t.setAttribute('class', h.id === picked ? 'picked' : ''));
    const near = new Set([picked]);
    lineEls.forEach((l) => {
      const mine = l.a === picked || l.b === picked, n = now(l), on = n >= min();
      l.path.setAttribute('stroke-width', (1 + Math.log10(n || 1) * 1.6).toFixed(2));
      l.title.textContent = `${name.get(l.a)} and ${name.get(l.b)}: ${plural(n, 'shared email')}`;
      if (mine && on) { near.add(l.a); near.add(l.b); }
      l.path.setAttribute('class', `net-link${on ? '' : ' off'}${mine && on ? ' on' : ''}`);
      if (mine && on) l.path.parentNode.append(l.path);
    });
    nodeEls.forEach((n) => { n.g.setAttribute('class', `net-node${n.id === picked ? ' picked' : near.has(n.id) ? ' near' : emailsOf(n.id) ? '' : ' none'}`); n.g.querySelector('.net-dot').setAttribute('r', (5 + 9 * (Math.log(emailsOf(n.id) + 1) / Math.log(maxE + 1))).toFixed(1)); n.g.setAttribute('aria-pressed', String(n.id === picked)); });
    const rows = lineEls.filter((l) => (l.a === picked || l.b === picked) && now(l) >= min()).map((l) => ({ id: l.a === picked ? l.b : l.a, n: now(l) })).sort((a, b) => b.n - a.n);
    const max = rows.length ? rows[0].n : 1;
    const years = fillYears(new Map(Object.entries(NET.years[picked] || {}).map(([y, n]) => [+y, n])));
    const open = el('button', { type: 'button', 'aria-haspopup': 'dialog', text: 'Open the dossier' });
    open.addEventListener('click', () => openDossier(picked));
    const versus = el('button', { type: 'button', text: 'Compare with someone' });
    versus.addEventListener('click', () => { compare(picked, pairB === picked ? (rows[0] || { id: pairA }).id : pairB); $('#compare').scrollIntoView(); $('#cmp-b').focus({ preventScroll: true }); });
    $('#net-panel').replaceChildren(...[
      el('h3', { text: name.get(picked) }),
      el('p', { class: 'asof', text: `Named in ${plural(emailsOf(picked), 'email')}${year ? ` dated ${year}` : ''}.` }), el('div', { class: 'chips' }, open, versus),
      el('h4', { text: `Emails${year ? ` from ${year}` : ''} that also name` }),
      rows.length ? el('ol', { class: 'net-rows' }, rows.map((r) => {
        const b = el('button', { type: 'button', class: 'net-row' }, el('span', { text: name.get(r.id) }), el('span', { class: 'net-n', text: fmt(r.n) }), el('span', { class: 'net-bar', style: `width:${(r.n / max) * 100}%` }));
        b.addEventListener('click', () => pick(r.id));
        return el('li', {}, b);
      })) : el('p', { text: 'No one, at this setting. Lower the number to see weaker links.' }),
      years.size ? el('h4', { text: 'Emails by year' }) : null,
      years.size ? yearColumns(el, years, { label: `Emails naming ${name.get(picked)}, by year` }) : null].filter(Boolean));
  }

  // Compare two people.
  let pairA = 'maxwell', pairB = 'andrew';
  const byName = [...people].sort((a, b) => a.name.localeCompare(b.name));
  const [selA, selB] = ['cmp-a', 'cmp-b'].map((id) => el('select', { id }, byName.map((p) => el('option', { value: p.id, text: p.name }))));
  $('#cmp-tools').replaceChildren(el('label', {}, 'First person ', selA), el('label', {}, 'Second person ', selB));
  selA.addEventListener('change', () => compare(selA.value, selB.value));
  selB.addEventListener('change', () => compare(selA.value, selB.value));
  function compare(a, b) {
    pairA = selA.value = a; pairB = selB.value = b;
    const out = $('#cmp-out');
    if (a === b) { out.replaceChildren(el('p', { text: 'Choose two different people.' })); return; }
    const l = pair.get(`${a}|${b}`), nums = (o) => new Map(Object.entries(o || {}).map(([y, n]) => [+y, n]));
    const three = [[`Emails naming ${name.get(a)}`, nums(NET.years[a]), NET.emails[a]], [`Emails naming ${name.get(b)}`, nums(NET.years[b]), NET.emails[b]], ['Emails naming both', nums(l && l.byYear), l ? l.n : 0]];
    const ys = three.flatMap((t) => [...t[1].keys()]);
    const lo = Math.min(...ys), hi = Math.max(...ys);
    const common = people.map((p) => { const x = pair.get(`${a}|${p.id}`), y = pair.get(`${b}|${p.id}`); return x && y ? { id: p.id, n: Math.min(x.n, y.n), x: x.n, y: y.n } : null; }).filter(Boolean).sort((p, q) => q.n - p.n).slice(0, 8);
    // A surname alone counts only when it is not also a common word, first name or shared family name.
    const VAGUE = ['black', 'andrew', 'clinton', 'trump', 'starr', 'mitchell', 'rodgers', 'richardson', 'strauss', 'poole'];
    const has = (i, id) => i.tags.some((t) => t.type === 'person' && t.id === id) || i.text.includes(name.get(id).toLowerCase())
      || (!VAGUE.includes(id) && new RegExp(`\\b${shortName.get(id)}\\b`).test([i.summary, i.quote, i.from, i.to].join(' ')));
    const both = explorer ? explorer.items.filter((i) => has(i, a) && has(i, b)) : [];
    const cards = both.map(readItem), rest = cards.slice(4), more = el('button', { type: 'button', text: `Show ${rest.length} more` });
    rest.forEach((c) => { c.hidden = true; });
    more.addEventListener('click', () => { rest.forEach((c) => { c.hidden = false; }); more.remove(); });
    out.replaceChildren(
      el('p', { class: 'count', text: l ? `${plural(l.n, 'email')} ${l.n === 1 ? 'names' : 'name'} both` : 'Fewer than 3 emails name both' }),
      el('div', { class: 'cmp-charts' }, three.map(([t, m, n]) => {
        for (let y = lo; y <= hi; y++) if (!m.has(y)) m.set(y, 0);
        return el('figure', {}, el('figcaption', {}, t, el('small', { text: fmt(n) + (n || l ? ' in all' : ' or too few to list') })), yearColumns(el, m, { label: `${t}, by year` }));
      })),
      el('p', { class: 'asof', text: 'Each chart has its own scale, so compare the timing, not the heights. Emails without a date are not in the charts.' }),
      el('div', { class: 'cols' },
        el('div', {}, el('h4', { text: 'Named alongside both of them' }), common.length ? el('table', { class: 'counts' }, el('thead', {}, el('tr', {}, el('th', { text: 'Name' }), el('th', { text: `With ${shortName.get(a)}` }), el('th', { text: `With ${shortName.get(b)}` }))),
          el('tbody', {}, common.map((c) => el('tr', {}, el('td', { text: name.get(c.id) }), el('td', { class: 'n', text: fmt(c.x) }), el('td', { class: 'n', text: fmt(c.y) }))))) : el('p', { text: 'No one else on the map.' })),
        el('div', {}, el('h4', { text: 'Checked findings that mention both names' }), cards.length ? el('div', { class: 'reads one' }, cards) : el('p', { text: 'None among the published findings.' }), rest.length ? more : null)),
      el('p', { class: 'asof' }, el('a', { href: `#compare-${a}-${b}`, text: 'Link to this comparison' })));
  }
  const fromHash = () => {
    const [, a, b] = /^#compare-(\w+)-(\w+)$/.exec(location.hash) || [];
    if (name.has(a) && name.has(b)) { compare(a, b); $('#compare').scrollIntoView(); }
  };
  window.addEventListener('hashchange', fromHash);

  $('#net-method').textContent = `${NET.method} Pairs with fewer than ${NET.min_shared} shared emails in total are left out.`;
  $('#connections').hidden = false;
  compare(pairA, pairB);
  pick(picked);
  fromHash();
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
