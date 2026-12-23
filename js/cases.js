// The printable page and the quick view use the same generated, source-linked article.
export function prepareFile(file, modal = false) {
  const panels = [...file.querySelectorAll('.cf-panel')];
  const links = [...file.querySelectorAll('[data-panel]')];
  const full = file.querySelector('.cf-full');
  const filter = file.querySelector('.cf-filter');
  const input = filter.querySelector('input');
  const results = file.querySelector('.cf-results');
  const entries = [...file.querySelectorAll('.cf-entry')];
  const normalize = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  const haystack = entries.map(item => normalize(item.textContent + ' ' + (item.querySelector('time')?.dateTime || '')));
  input.addEventListener('input', () => {
    const terms = normalize(input.value).split(/\s+/).filter(Boolean);
    let count = 0;
    entries.forEach((item, i) => {
      item.hidden = !terms.every(t => haystack[i].includes(t));
      if (!item.hidden) count++;
    });
    results.textContent = !terms.length ? '' : count ? count + ' of ' + entries.length + ' entries' : 'No entries match. Clear the filter to see the full chronology.';
  });
  filter.hidden = false;
  const activate = name => {
    const active = panels.find(p => p.id === name) || panels[0];
    panels.forEach(p => { p.hidden = p !== active; });
    links.forEach(link => {
      if (link.dataset.panel === active.id) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    full.href = file.dataset.path + '#' + active.id;
  };
  const chapters = [...file.querySelectorAll('[data-chapter]')];
  const sync = () => {
    const name = location.hash.slice(1);
    const chapter = chapters.find(item => item.id === name);
    activate(chapter ? chapter.closest('.cf-panel').id : name);
    if (chapter) chapter.scrollIntoView({block: 'start', behavior: 'instant'});
  };
  links.forEach(link => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (!modal && link.hash !== location.hash) history.pushState(null, '', link.hash);
    activate(link.dataset.panel);
  }));
  if (modal) {
    links.forEach(link => { link.href = file.dataset.path + '#' + link.dataset.panel; });
    file.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (event.target.closest('.cf-compare')) file.closest('dialog')?.close();
    });
    activate('chronology');
  } else {
    sync();
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    const print = file.querySelector('[data-print]');
    print.hidden = false;
    print.addEventListener('click', () => window.print());
    window.addEventListener('beforeprint', () => {
      file.querySelectorAll('details:not([open])').forEach(d => { d.dataset.printOpened = ''; d.open = true; });
    });
    window.addEventListener('afterprint', () => {
      file.querySelectorAll('[data-print-opened]').forEach(d => { d.open = false; delete d.dataset.printOpened; });
    });
  }
}

const article = document.querySelector('main > .case-file');
if (article) prepareFile(article);
