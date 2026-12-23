import { STATUS } from './claims.js?v=20261222h';

export function initOverview({ $, el, PEOPLE, ARCHIVE, CLAIMS }, explorer, filterClaims) {
  const nav = $('#nav'), toggle = $('#nav-toggle'), more = $('#more-nav'), help = $('#orbit-help');
  const hideNav = () => {
    more.open = false;
    toggle.setAttribute('aria-expanded', 'false');
    nav.classList.remove('open');
  };
  toggle.addEventListener('click', () => {
    if (nav.classList.contains('open')) hideNav();
    else { nav.classList.add('open'); toggle.setAttribute('aria-expanded', 'true'); }
  });
  document.addEventListener('click', e => {
    if (!nav.contains(e.target) && !toggle.contains(e.target) || e.target.closest('#nav a')) hideNav();
    if (!help.contains(e.target)) help.open = false;
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (help.open) { help.open = false; $('summary', help).focus(); }
    if (more.open) { more.open = false; $('summary', more).focus(); }
    else if (nav.classList.contains('open')) { hideNav(); toggle.focus(); }
  });
  const menu = Array.from(nav.querySelectorAll('a'));
  const sections = Array.from(document.querySelectorAll('main section[id]:not([hidden])'));
  let previous;
  const updateNav = () => {
    const current = sections.findLast(s => s.getBoundingClientRect().top < Math.min(200, innerHeight * .33));
    const id = !current || current.id === 'highlights' ? 'top' : current.id;
    if (previous === id) return;
    previous = id;
    menu.forEach(a => {
      if (a.hash === '#' + id) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  };
  window.addEventListener('scroll', updateNav, { passive: true });
  updateNav();
  $('#hero-search').disabled = false;
  $('#hero-search').addEventListener('click', () => $('#palette-open').click());
  const counts = { docs: ARCHIVE?.documents, findings: explorer?.items.length, people: PEOPLE.length, claims: CLAIMS?.claims.length };
  for (const [id, total] of Object.entries(counts)) {
    const metric = $('#m-' + id);
    if (total == null) metric.closest('a').hidden = true;
    else metric.textContent = total.toLocaleString('en-US');
  }
  if (!CLAIMS) return;
  const { claims } = CLAIMS;
  const rail = el('div', { class: 'rail', 'aria-hidden': 'true' });
  const legend = el('div', { class: 'dist-key' });
  for (const [key, label] of Object.entries(STATUS)) {
    const n = claims.filter(c => c.status === key).length;
    const pick = () => filterClaims(key);
    const color = 'tone-' + key;
    const segment = el('span', { class: color, style: 'flex:' + n, title: n + ' ' + label });
    segment.addEventListener('click', pick);
    rail.append(segment);
    const button = el('button', { type: 'button', class: color, text: n + ' ' + label, 'aria-label': 'Show ' + n + ' ' + label.toLowerCase() + ' claims' });
    button.addEventListener('click', pick);
    legend.append(button);
  }
  $('#distribution').replaceChildren(rail, legend);
  $('#brief-items').replaceChildren();
  const picks = ['jail-rounds', 'immunity', 'tunnels', 'harvard-gift'];
  for (const id of picks) {
    const c = claims.find(c => c.id === id);
    if (!c) continue;
    const total = c.sources.length;
    $('#brief-items').append(el('a', { class: 'brief-row', href: '#claim-' + c.id },
      el('span', { class: 'headline', 'data-nosnippet': true, text: c.title }),
      el('span', { class: 'rating tone-' + c.status, text: STATUS[c.status] }),
      el('span', { text: total + (total === 1 ? ' source' : ' sources') }),
      el('span', { text: c.topic }), el('span', { 'aria-hidden': 'true', class: 'row-link' }, $('.hero-actions a svg').cloneNode(true))));
  }
  $('#highlights').hidden = false;
}
