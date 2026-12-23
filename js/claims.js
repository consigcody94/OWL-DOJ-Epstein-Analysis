export const STATUS = { documented: 'Documented', partly: 'Mixed', unproven: 'Unproven', false: 'False' };
const stamp = (n) => [Math.floor(n / 3600) || '', String(Math.floor(n / 60) % 60).padStart(2, '0'), String(n % 60).padStart(2, '0')].filter(Boolean).join(':');
const watch = (id, at = 0) => 'https://www.youtube.com/watch?v=' + id + (at ? '&t=' + at + 's' : '');
const shortViews = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1000) + 'K';
const normalize = (s) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function claimKeywords(c, data) {
  return [c.claim, c.answer, c.topic, c.gap, ...c.shows, ...c.sources.map((s) => [s.title, s.outlet, s.doc].join(' ')),
    ...(c.clips || []).map((m) => {
      const v = data.videos.find((x) => x.id === m.video);
      return [v.channel, v.title, m.note, stamp(m.at)].join(' ');
    })].join(' ');
}

export function initClaims({ $, el, PEOPLE, CLAIMS, safeUrl, openDossier }) {
  if (!CLAIMS) return;
  const { claims, videos, threads, queries, method, sample } = CLAIMS;
  const name = new Map(PEOPLE.map((p) => [p.id, p.name]));
  const byId = new Map(claims.map((c) => [c.id, c]));
  const media = new Map(videos.map((v) => [v.id, v]));
  const btn = (label, action, attrs = {}) => {
    const b = el('button', { type: 'button', text: label, ...attrs });
    b.addEventListener('click', action);
    return b;
  };
  const link = (href, text, cls) => el('a', { href, text, class: cls, rel: 'noopener noreferrer', target: '_blank' });
  const clips = claims.flatMap((c) => (c.clips || []).map((m) => ({ ...m, claim: c })));
  const sourceCount = new Set(claims.flatMap((c) => c.sources.map((s) => s.url))).size;
  const stat = (n, text) => el('span', {}, el('b', { text: n }), ' ' + text);
  const showClip = (m) => {
    const v = media.get(m.video);
    return el('li', {}, link(watch(v.id, m.at), '▶ ' + stamp(m.at) + ' · ' + v.channel, 'play-clip'),
      el('small', { text: v.title + ' · ' + shortViews(v.views) + ' views' }), el('p', { text: m.note }));
  };
  const claimLink = (c) => {
    const a = el('a', { href: '#claim-' + c.id, text: c.answer });
    a.addEventListener('click', (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      if (location.hash !== a.hash) history.pushState(null, '', a.hash);
      reveal(c.id, false);
    });
    return a;
  };
  const build = (c) => {
    const clips = c.clips || [];
    const sources = el('ul', { class: 'plain' }, c.sources.map((s) => el('li', {},
      safeUrl(s.url) ? link(s.url, s.title) : s.title, el('small', { text: s.outlet || 'DOJ library · released document' }))));
    const summary = el('summary', {},
      el('span', { class: 'verdict v-' + c.status, text: STATUS[c.status] }),
      el('span', { class: 'claim-title', 'data-nosnippet': true, text: c.title }),
      el('span', { class: 'claim-topic', text: c.topic }));
    const body = el('div', { class: 'claim-body' },
      el('div', { class: 'claim-copy' },
        el('h4', { text: 'Question presented' }), el('p', { text: c.claim, 'data-nosnippet': true }),
        el('h4', { text: 'Short answer' }), el('p', { class: 'claim-answer', text: c.answer }),
        el('h4', { text: 'Record and analysis' }), el('ul', {}, c.shows.map((text) => el('li', { text }))),
        el('h4', { text: 'Limits of the evidence' }), el('p', { text: c.gap }),
        el('h4', { text: 'Authorities and sources' }), sources),
      el('aside', { class: 'claim-context', 'aria-label': 'Video context and related claims' },
        clips.length ? [el('h4', { text: 'Video references' }), el('ul', { class: 'plain clip-list' }, clips.map(showClip))] : null,
        el('h4', { text: 'Related issues' }), el('ul', { class: 'plain related' }, c.related.map((id) => el('li', {}, claimLink(byId.get(id))))),
        c.people.length ? el('p', { class: 'chips' }, c.people.filter((id) => name.has(id)).map((id) =>
          openDossier ? btn(name.get(id), () => openDossier(id), { class: 'chip', 'aria-haspopup': 'dialog' }) :
            link('https://owl.phosphor-os.org/#person-' + id, name.get(id)))) : null,
        el('a', { class: 'permalink', href: '/fact-checks/' + c.id + '/', text: 'Read the memorandum →' })));
    const node = el('details', { class: 'claim', id: 'claim-' + c.id }, summary, body);
    return { c, node, summary, haystack: normalize(c.title + ' ' + claimKeywords(c, CLAIMS)) };
  };
  const cards = claims.map(build);
  const list = $('#claims-list'), empty = $('#claims-empty');
  list.replaceChildren(...cards.map((x) => x.node));
  const nav = el('div', { class: 'path-nav', role: 'group', 'aria-label': 'Reading paths' });
  const intro = el('div', { class: 'path-intro' });
  const statusRow = el('div', { class: 'tools verdicts', role: 'group', 'aria-label': 'Evidence rating' });
  const search = el('input', { type: 'search', placeholder: 'Search claims, channels or IDs', 'aria-label': 'Search claims, channels or document IDs' });
  const video = el('select', { 'aria-label': 'Filter by YouTube video' }, el('option', { value: '', text: 'All video sources' }),
    el('option', { value: '*', text: 'With a video timestamp' }),
    videos.map((v) => el('option', { value: v.id, text: shortViews(v.views) + ' · ' + v.channel + ' · ' + v.title })));
  const count = el('span', { role: 'status', 'aria-live': 'polite' });
  const reset = btn('Clear filters', () => { clear(); draw(); search.focus({ preventScroll: true }); }, { class: 'text-button' });
  const order = el('div', { class: 'claim-count' }, count, reset);
  const details = el('details', { class: 'claims-method' },
    el('summary', { text: 'Assessment criteria and selection of video references' }),
    el('p', { text: method }), el('p', { text: sample }), el('p', { text: 'Searches included “' + queries.join('”, “') + '”.' }),
    el('p', { text: 'A citation to a video identifies a discussion or rebuttal. It implies no endorsement by the speaker. Transcriptions may contain errors. Links open in a new tab. Some Justice Department records require age verification.' }));
  const directory = el('details', { class: 'claims-method video-index' },
    el('summary', { text: 'Browse the ' + videos.length + ' videos by views' }),
    el('p', { text: 'View counts reflect the search sample. Titles link to YouTube. Select a timestamp count to examine the passages cited, including questions and rebuttals.' }),
    el('ol', { class: 'plain video-rows' }, videos.map((v) => {
      const n = clips.filter((m) => m.video === v.id).length;
      return el('li', {},
        el('div', {}, link(watch(v.id), v.title), el('small', { text: v.channel + ' · ' + stamp(v.seconds) })),
        el('span', { text: v.views.toLocaleString('en-US') + ' views' }),
        btn(n + (n === 1 ? ' timestamp' : ' timestamps'), () => {
          clear(); video.value = v.id; directory.open = false; draw();
          intro.scrollIntoView({ behavior: 'instant', block: 'start' });
          video.focus({ preventScroll: true });
        }, { 'aria-label': 'Show ' + n + ' timestamps for ' + v.title }));
    })));
  const notes = el('div', { class: 'claim-notes' }, directory, details);
  $('#claims-tools').replaceChildren(
    el('div', { class: 'claim-stats' }, stat(claims.length, 'claims'), stat(sourceCount, 'sources'), stat(videos.length, 'videos'), stat(clips.length, 'timestamps')),
    notes, nav, intro, el('div', { class: 'tools claim-search' }, search, video), statusRow, order);
  let path = null, status = '';
  const paths = [null, ...threads].map((t) => btn(t ? t.label : 'All claims', () => {
    clear(); path = t; draw();
  }));
  nav.append(...paths);
  const ratings = [['', 'All ratings'], ...Object.entries(STATUS)].map(([s, text]) => {
    const b = btn(text, () => { status = s; draw(); });
    statusRow.append(b);
    return { b, s, text };
  });
  function clear() {
    status = ''; path = null; search.value = ''; video.value = '';
  }
  function draw() {
    const q = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
    const v = media.get(video.value);
    const eligible = (x) => (!path || path.ids.includes(x.c.id)) && q.every((w) => x.haystack.includes(w)) &&
      (!video.value || (x.c.clips || []).some((m) => video.value === '*' || m.video === video.value));
    const matches = cards.filter(eligible);
    const current = matches.filter((x) => !status || x.c.status === status);
    for (const x of cards) x.node.hidden = !current.includes(x);
    ratings.forEach(({ b, s, text }) => {
      b.setAttribute('aria-pressed', String(status === s));
      b.textContent = text + ' ' + matches.filter((x) => !s || x.c.status === s).length;
    });
    paths.forEach((b, i) => b.setAttribute('aria-pressed', String((threads[i - 1] || null) === path)));
    const ids = path ? path.ids : claims.map((c) => c.id);
    const key = path ? path.label : 'all';
    if (list.dataset.sort !== key) {
      const order = cards.slice().sort((a, b) => ids.indexOf(a.c.id) - ids.indexOf(b.c.id));
      list.replaceChildren(...order.map((x) => x.node));
      list.dataset.sort = key;
    }
    intro.replaceChildren();
    if (v) {
      const passages = clips.filter((m) => m.video === v.id).sort((a, b) => a.at - b.at);
      intro.append(el('div', {}, el('h3', {}, link(watch(v.id), v.title)), el('p', { text: v.channel + ' · ' + v.views.toLocaleString('en-US') + ' views · ' + stamp(v.seconds) })),
        el('ul', { class: 'plain path-links' }, passages.map((m) => el('li', {}, link(watch(v.id, m.at), stamp(m.at), 'play-clip'), ' ', claimLink(m.claim)))));
    } else {
      const t = path || {
        title: 'Scope of the review',
        summary: 'A 2014 service report documents use of sulfuric acid before the 2018 requisition. A later copy of the jail video includes the disputed interval. The Second Circuit addressed the geographic scope of the Florida agreement. Each review identifies the question presented, the supporting record and the limits of the conclusion.',
        ids: ['sulfuric-acid', 'missing-minute', 'immunity']
      };
      intro.append(el('div', {}, el('h3', { text: t.title }), el('p', { text: t.summary })),
        el('ol', { class: 'path-links' }, (t.featured || t.ids.slice(0, 3)).map((id) => el('li', {}, claimLink(byId.get(id))))));
    }
    count.textContent = current.length + ' of ' + claims.length + ' claims';
    reset.hidden = !status && !q.length && !path && !video.value;
    empty.hidden = current.length !== 0;
  }
  search.addEventListener('input', draw);
  video.addEventListener('change', () => { path = null; status = ''; search.value = ''; draw(); });
  function reveal(id, external) {
    const x = cards.find((y) => y.c.id === id);
    if (!x) return;
    if (external || x.node.hidden) { clear(); draw(); }
    x.node.open = true;
    x.summary.focus({ preventScroll: true });
    x.node.scrollIntoView({ behavior: 'instant', block: 'start' });
  }
  const fromHash = () => { if (location.hash.startsWith('#claim-')) reveal(location.hash.slice(7), true); };
  $('#claims').hidden = false;
  draw();
  window.addEventListener('hashchange', fromHash);
  fromHash();
  return key => {
    clear(); status = key; draw();
    if (location.hash !== '#claims') history.pushState(null, '', '#claims');
    const active = ratings.find(r => r.s === key);
    active.b.focus({ preventScroll: true });
    statusRow.scrollIntoView({ behavior: 'instant', block: 'start' });
  };
}
