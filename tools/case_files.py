"""Build public OWL case files from reviewed references and the existing public sample.

The page map is an explicit allowlist. A changed excerpt or summary requires a new
page check. No local search database or unpublished material is used by this build.
"""
from collections import defaultdict
from datetime import datetime
from hashlib import sha256
from html import escape as esc
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
ASSET_VERSION = '20261223a'
EXT = 'target="_blank" rel="noopener noreferrer"'
SHAPES = {
    'pin': 'M12 22S4.5 14 4.5 9a7.5 7.5 0 1 1 15 0C19.5 14 12 22 12 22ZM12 6a3 3 0 1 0 .01 6A3 3 0 0 0 12 6Z',
    'page': 'M5 2.5h9l5 5v14H5zM14 3v5h5M8.5 12h7M8.5 16h5',
    'time': 'M6 3v18M10 6h11M10 12h7M10 18h11M3 6h3M3 12h3M3 18h3',
    'links': 'M10 6.5a3 3 0 1 1 0 .01M3 18a3 3 0 1 1 0 .01M16 18a3 3 0 1 1 0 .01M11.4 9l-4 6.4m7-6.4 3.5 6.4M9 18h7',
    'book': 'M3 4h7l2 2 2-2h7v16h-7l-2 1-2-1H3zM12 6v15M6 9h3M15 9h3M6 13h3M15 13h3',
    'arrow': 'M5 19 19 5M7 5h12v12',
    'print': 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
    'search': 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
}


def icon(key):
    return f'<svg class="cf-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="{SHAPES[key]}"/></svg>'


def route(key):
    assert re.fullmatch('[a-z_]+', key)
    return '/people/' + key.replace('_', '-') + '/'


def validate(url):
    p = urlsplit(url)
    assert p.scheme == 'https' and not (p.username or p.password or p.fragment)
    assert p.hostname in {'www.justice.gov', 'oig.justice.gov', 'www.govinfo.gov',
                          'ww3.ca2.uscourts.gov', 'media-cdn.rollcall.com',
                          'storage.courtlistener.com', 'www.dropbox.com',
                          'www.faa.gov', 'static.foxnews.com', 'assets.getkino.com',
                          'press.vatican.va', 'www.archivioapostolicovaticano.va', 'www.tf1info.fr',
                          'www.vatican.va', 'www.enav.it', 'www.sia.aviation-civile.gouv.fr',
                          'www.lrt.lt', 'www.metas.admin.ch', 'epstein-data.com'}
    if p.hostname == 'www.lrt.lt':
        assert p.path.startswith('/naujienos/lietuvoje/2/2828449/')
    if p.hostname == 'www.metas.admin.ch':
        assert p.path == '/en/swiss-time'
    if p.hostname == 'epstein-data.com':
        assert re.fullmatch(r'/pdf/EFTA\d{8}\.pdf', p.path)
    if p.hostname == 'www.vatican.va':
        assert p.path.startswith(('/content/john-paul-ii/en/homilies/', '/content/francesco/en/homilies/',
                                  '/news_services/press/servizio/documents/viaggi/'))
    if p.hostname == 'www.enav.it':
        assert p.path == '/en/people/looking-up/enav-sites'
    if p.hostname == 'www.sia.aviation-civile.gouv.fr':
        assert p.path.startswith('/media/dvd/eAIP_') and p.path.endswith('/pdf/FR-GEN-2.4-fr-FR.pdf')
    if p.hostname == 'assets.getkino.com':
        assert re.fullmatch(r'/documents/(HOUSE_OVERSIGHT_\d{6}\.jpg|EFTA\d{8}\.pdf)', p.path)
    if p.hostname == 'press.vatican.va':
        assert p.path.startswith(('/content/salastampa/it/bollettino/pubblico/',
                                  '/content/salastampa/en/bollettino/pubblico/'))
    if p.hostname == 'www.archivioapostolicovaticano.va':
        assert p.path.startswith('/content/aav/en/')
    if p.hostname == 'www.tf1info.fr':
        assert p.path.startswith('/international/verif-affaire-jeffrey-epstein-')
    if p.hostname == 'static.foxnews.com':
        assert p.path == '/foxnews.com/content/uploads/2025/10/house-oversight-epstein-documents-combined.pdf'
    if p.hostname == 'www.faa.gov':
        assert p.path.startswith('/documentLibrary/media/Order/')
    if p.hostname == 'www.dropbox.com':
        assert p.path.startswith('/scl/fo/') and p.path.endswith('.jpg')
    if p.hostname == 'storage.courtlistener.com':
        assert p.path.startswith(('/recap/gov.uscourts.nysd.539612/', '/recap/gov.uscourts.nysd.447706/'))
    return esc(url)


def stamp(date):
    if not date:
        return '<span class="cf-undated">Undated</span>'
    fmt = {4: '%Y', 7: '%Y-%m', 10: '%Y-%m-%d'}[len(date)]
    day = datetime.strptime(date, fmt)
    label = day.strftime({4: '%Y', 7: '%b %Y', 10: '%d %b %Y'}[len(date)])
    return f'<time datetime="{date}">{label}</time>'


def cite(m, page=None, label=None):
    page = page or m.get('page')
    url = validate(m['url'])
    if page:
        assert type(page) is int and page > 0 and url.endswith(('.pdf', '/dl'))
        url += f'#page={page}'
    title = esc(m['doc']) + (f' · p. {page}' if page else '')
    if 'folio' in m:
        title += f' · p. {m["folio"]} of {m["length"]}'
    return (f'<a class="cf-cite" {EXT} href="{url}" aria-label="Open {title} in a new tab">'
            f'{label or title}{icon("arrow")}</a>')


def source_set(m):
    return [m, *m.get('context', []), *m.get('support', [])]


def sources(m):
    return ''.join(cite(item) + ''.join(cite(item, p, f'p. {p}') for p in item.get('also', []))
                   for item in source_set(m))


def flight_rows(m):
    if 'legs' not in m:
        return ''
    lines = []
    for leg in m['legs']:
        number, route = leg['number'], leg['route']
        assert type(number) is int and re.fullmatch(r'[A-Z]{3} → [A-Z]{3}', route)
        assert leg['status'] in ('Named', 'By title', 'Adjacent')
        lines.append(f'''<div class="cf-leg"><dt><b>{number} · {route}</b>
<small>{leg["status"]}</small></dt><dd>{esc(leg["remarks"])}</dd></div>''')
    return f'<dl class="cf-legs" aria-label="Log entries and adjacent legs">{"".join(lines)}</dl>'


def release_page(stamp, spec):
    # The committee publishes individual images. Its OPT index defines each
    # document's first stamp and page count, even for multi-exhibit filings.
    scan = spec['scans'][stamp]
    validate(scan['url'])
    assert urlsplit(scan['url']).path.endswith('/' + stamp + '.jpg')
    prefix = re.fullmatch(r'(HOUSE_OVERSIGHT_|DOJ-OGR-)(\d+)', stamp)[1]
    assert scan['first'].startswith(prefix)
    page = int(stamp[len(prefix):]) - int(scan['first'][len(prefix):]) + 1
    assert 1 <= page <= scan['length']
    return dict(scan, doc=stamp, folio=page)


def clean(text, extra, comparison=None):
    # Only the published summaries may contain these related document identifiers.
    text = esc(text)
    def replace(match):
        ref = match[0]
        if comparison and ref == comparison['doc']:
            return cite(comparison)
        return cite({'doc': ref, 'url': extra[ref]})
    return re.sub(r'\bEFTA\d{8}\b', replace, text)


def load_sources(spec, reads):
    records = {}
    owner = defaultdict(list)
    for key, group in reads['people'].items():
        for m in group['items']:
            ref = m['doc']
            pin = spec['pins'].get(ref)
            if not pin:
                continue
            assert key == pin['person'] and ref not in records
            digest = sha256(json.dumps(m, sort_keys=True).encode()).hexdigest()[:16]
            if digest != pin['digest']:
                raise ValueError(f'{ref} has changed. Recheck the cited passage and page.')
            item = {**m, **pin}
            if item.get('omit_excerpt'):
                item.pop('quote', None)
            if 'scans' in pin:
                primary, *context = [release_page(s, spec) for s in pin['scans']]
                assert m['url'] == primary['url']
                assert ref in (primary['first'], primary['doc'])
                item.update(primary, context=context)
            elif 'edition' in pin:
                url, fragment = m['url'].rsplit('#', 1)
                assert fragment == f"page={pin['page']}"
                item.update(url=url, doc=pin['edition'])
            else:
                assert item['url'].endswith('/' + ref.replace('HOUSE_OVERSIGHT', 'House_Oversight') + '.pdf')
            records[ref] = item
            owner[key].append(ref)
    assert records.keys() == spec['pins'].keys()
    for key, item in spec['supplement'].items():
        assert key not in records
        if 'scans' in item:
            primary, *context = [release_page(s, spec) for s in item['scans']]
            item = dict(item, **primary, context=context)
        validate(item['url'])
        records[key] = item
        for person in item['persons']:
            owner[person].append(key)
    return records, owner


def attachment_table(attachments):
    rows = []
    for entry in attachments:
        assert re.fullmatch(r'IMG_\d{4}\.jpg', entry['name'], re.I)
        assert type(entry['count']) is int and entry['count'] > 0
        rows.append(f'''<tr><th scope="row">{esc(entry['name'])}</th>
<td>{entry['count']}</td><td>{esc(entry['context'])}</td></tr>''')
    return f'''<table class="cf-attachments">
<caption>Filename references in the records reviewed</caption>
<thead><tr><th scope="col">June filename</th><th scope="col">Records</th>
<th scope="col">July 31 list</th></tr></thead><tbody>{''.join(rows)}</tbody></table>'''


def inquiry_panel(review, records, register):
    """Render a comparison without counting possible matches as dated events."""
    items = []
    chapters = {}
    for block in review['sections']:
        anchor = ''
        if 'chapter' in block:
            slug, name = block['chapter']
            assert re.fullmatch('[a-z-]+', slug) and slug not in chapters
            chapters[slug] = name
            anchor = f' id="{slug}" data-chapter tabindex="-1"'
        evidence = []
        for ref in block['sources']:
            item = records[ref] if isinstance(ref, str) else ref
            register(item)
            evidence.append(sources(item))
        assert evidence
        route_html = ''
        if 'route' in block:
            legs = []
            for leg in block['route']:
                assert type(leg['number']) is int
                legs.append(f'''<li><div>{stamp(leg["date"])}<small>Trip {leg["number"]}</small></div>
<div><b>{esc(leg["sector"])}</b><small>{esc(leg["codes"])}</small></div>
<p>{esc(leg["record"])}</p></li>''')
            route_html = f'<ol class="cf-route" aria-label="Aircraft movements">{"".join(legs)}</ol>'
        table = attachment_table(block['attachments']) if 'attachments' in block else ''
        items.append(f'''<section class="cf-question">
<div{anchor}><span>{esc(block["label"])}</span><h3>{esc(block["title"])}</h3></div>
<div><p>{esc(block["finding"])}</p>{route_html}{table}<p class="cf-qualification">{esc(block["limit"])}</p>
<div class="cf-sources">{"".join(evidence)}</div></div></section>''')
    jumps = ' '.join(f'<a href="{route(review["owner"])}#{key}">{esc(name)}</a>'
                     for key, name in chapters.items())
    return f'''<div id="{review['id']}" class="cf-panel cf-inquiry" data-nosnippet>
<h2>{esc(review["heading"])}</h2><p class="cf-conclusion">{esc(review["answer"])}</p>
<nav class="cf-jumps" aria-label="Sections in the Rome review">{jumps}</nav>
{"".join(items)}<p class="cf-method">{esc(review["scope"])}</p></div>'''


def build_cases(read, meta, titles):
    spec = json.loads((ROOT / 'tools/case_sources.json').read_bytes())
    people = {p['id']: p for p in read('persons-database')['persons']}
    files = spec['files']
    report = spec['inquiry']
    assert report['owner'] in files and re.fullmatch('[a-z-]+', report['id'])
    report_url = route(report['owner']) + '#' + report['id']
    assert len(people) == 43 and people.keys() == files.keys()
    assert sorted(v['number'] for v in files.values()) == list(range(1, len(files)+1))
    records, owner = load_sources(spec, read('document-reads'))
    assert owner.keys() == people.keys()
    net = read('network')['emails']
    related = defaultdict(list)
    for c in read('claims')['claims']:
        for person in c['people']:
            related[person].append(c['id'])
    related['epstein'] = ['immunity', 'victim-notice', 'work-release', 'jail-rounds', 'will']
    for k in ['kellen', 'marcinkova', 'groff']:
        related[k] = ['immunity']
    links = defaultdict(list)
    pairs = set()
    for row in spec['references']:
        a, b, key = row['a'], row['b'], row['source']
        assert a != b and (key in owner[a] or key in owner[b])
        pair = frozenset([a, b])
        assert pair not in pairs, (a, b)
        pairs.add(pair)
        if 'additional' in row:
            assert row['additional'] in owner[a] + owner[b]
        links[a].append((b, row))
        links[b].append((a, row))
    assert links.keys() == people.keys()

    def save(path, title, description, content, file_page=False, style_version=ASSET_VERSION):
        out = ROOT / path.strip('/') / 'index.html'
        out.parent.mkdir(exist_ok=True, parents=True)
        head = meta(path, title, description, 'WebPage' if file_page else 'CollectionPage')
        out.write_text(f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{head}
<link rel="preload" as="font" type="font/woff2" href="/assets/type/newsreader.woff2" crossorigin>
<link rel="stylesheet" href="/css/site.css?v=20261222h">
<link rel="stylesheet" href="/css/cases.css?v={style_version}">
<script type="module" src="/js/cases.js?v={style_version}"></script>
</head>
<body class="case-edition">
<a class="skip" href="#main">Skip to file</a>
<header class="bar"><div class="wrap cf-mast">
<a class="bar-name" href="/" aria-label="OWL home"><img class="seal" width="52" height="52" src="/assets/owl-civic-seal.jpg" alt="">OWL</a>
<nav aria-label="Archive"><a href="/people/" aria-current="page">Case files</a><a href="/archive/">Archive</a><a href="/fact-checks/">Fact checks</a><a href="/sources/">Sources</a></nav>
<a href="/#people">Interactive index {icon('arrow')}</a></div></header>
<main id="main" class="cf-page">
{content}
</main>
<footer class="cf-page cf-foot">OWL conducts independent public-record research. Its file numbers and exhibit labels are editorial references. They have no official docket status. <a href="/sources/">Method and corrections</a></footer>
</body>
</html>
''', encoding='utf8', newline='\n')

    directory = []
    for person, profile in people.items():
        path = route(person)
        name = esc(profile['name'])
        f = files[person]
        number = f'{f["number"]:02}'
        subject = esc(f['subject'])
        primary = records[f['source']]
        assert f['source'] in owner[person]
        if 'limit_source' in f:
            assert f['limit_source'] in owner[person]
        limit_ref = ' ' + cite(records[f['limit_source']]) if 'limit_source' in f else ''
        ordered = sorted(owner[person], key=lambda k: records[k].get('date') or '9999')
        peers = sorted(links[person], key=lambda entry: people[entry[0]]['name'])
        exhibits = {}
        def refnum(m):
            return f'{exhibits.setdefault(m["url"], len(exhibits)+1):02}'
        def register_sources(m):
            nums = []
            for item in source_set(m):
                nums.append(refnum(item))
                citations[item['url']][item.get('page')] = item
            return ', '.join(nums)
        citations = defaultdict(dict)
        timeline, connections, register = [], [], []
        for key in ordered:
            m = records[key]
            kind = esc(m['kind'])
            date = m.get('date', '')
            no = register_sources(m)
            content = clean(m['summary'], spec['related'])
            excerpt = ''
            if m.get('quote'):
                excerpt = (f'<details><summary>View transcribed excerpt</summary>'
                           f'<blockquote>“{esc(m["quote"])}”</blockquote></details>')
            comparison = records.get(m.get('compare'))
            if comparison:
                assert m['compare'] in owner[person]
            note = f'<p class="cf-note">{clean(m["note"], spec["related"], comparison)}</p>' if m.get('note') else ''
            if key == 'geneva-photos':
                note += f'<p class="cf-note"><a href="{route(report["owner"])}#geneva">Review the 2018 email and three filenames {icon("arrow")}</a></p>'
            elif key == 'island-photos':
                note += f'<p class="cf-note"><a href="{route(report["owner"])}#island-photos">Compare the island photo lists and the August reply {icon("arrow")}</a></p>'
            elif key in ('levine-trade', 'pope-photo-offer'):
                note += f'<p class="cf-note"><a href="{route(report["owner"])}#levine">Review the Levine correspondence and attachment evidence {icon("arrow")}</a></p>'
            elif key in report['links']:
                note += f'<p class="cf-note"><a href="{report_url}">{esc(report["link_text"])} {icon("arrow")}</a></p>'
            timeline.append(f'''<li class="cf-entry" id="record-{key.lower()}">
<div class="cf-date">{stamp(date)}<span>Ex. {no}</span></div>
<div class="cf-passage"><h3>{kind}</h3><p>{content}</p>{flight_rows(m)}{note}{excerpt}
<div class="cf-sources">{sources(m)}</div></div></li>''')
        for peer, row in peers:
            backing = []
            for field in ('source', 'additional'):
                if field not in row:
                    continue
                source = records[row[field]]
                no = register_sources(source)
                backing.append(f'<div class="cf-sources"><span>Ex. {no}</span>{sources(source)}</div>')
            jump = ''
            if person in net and peer in net:
                jump = f'<a class="cf-compare" href="/#compare-{person}-{peer}">Compare email references {icon("arrow")}</a>'
            connections.append(f'''<li class="cf-reference">
<div><span>{esc(row["category"])}</span>
<h3><a href="{route(peer)}">{esc(people[peer]["name"])}</a></h3></div>
<div><p>{esc(row["text"])}</p>{''.join(backing)}{jump}</div></li>''')
        if 'flight_review' in f:
            for item in f['flight_review']['comparisons']:
                register_sources(item)
        inquiry = inquiry_panel(report, records, register_sources) if person == report['owner'] else ''
        for url, no in exhibits.items():
            pages = citations[url]
            m = next(iter(pages.values()))
            all_pages = {p for item in pages.values() for p in ([item.get('page')] + item.get('also', [])) if p}
            provider = {'www.justice.gov': 'U.S. Department of Justice',
                        'www.govinfo.gov':'Congressional Record · U.S. Senate' if '/GPO-CRECB-' in url else 'U.S. District Court · S.D. Florida',
                        'www.faa.gov':'Federal Aviation Administration',
                        'static.foxnews.com':'House Oversight · Fox News mirror',
                        'assets.getkino.com':'DOJ · Copy via Kino' if url.endswith('.pdf') else 'House Oversight · Stamped scan via Kino',
                        'www.lrt.lt':'LRT · Lithuanian public broadcaster',
                        'www.metas.admin.ch':'METAS · Swiss Federal Institute of Metrology',
                        'epstein-data.com':'DOJ · Copy via Epstein Data',
                        'press.vatican.va':'Holy See Press Office · Daily bulletin',
                        'www.vatican.va':'Holy See · Itinerary and homilies',
                        'www.enav.it':'ENAV · Italian air navigation service',
                        'www.sia.aviation-civile.gouv.fr':'SIA · French aeronautical information service',
                        'www.archivioapostolicovaticano.va':'Vatican Apostolic Archive · Catalogue',
                        'www.tf1info.fr':'TF1 Info · Published photograph review',
                        'ww3.ca2.uscourts.gov':'U.S. Court of Appeals · Second Circuit',
                        'oig.justice.gov':'DOJ Office of the Inspector General',
                        'storage.courtlistener.com':'U.S. District Court · S.D.N.Y. · RECAP copy',
                        'www.dropbox.com':'House Oversight · Original page scan',
                        'media-cdn.rollcall.com':'DOJ · Copy via Roll Call' if '/epstein-files/EFTA' in url else 'House Oversight · Roll Call mirror'}[urlsplit(url).hostname]
            if 'folio' in m:
                provider += f' · Page {m["folio"]} of {m["length"]} · File begins at ' + esc(m['first'])
            page_links = ''.join(cite(m, p, f'p. {p}') for p in sorted(all_pages))
            register.append(f'''<li><span>Ex. {no:02}</span><div><h3>{cite(m,label=esc(m['doc']))}</h3>
<p>{provider}</p></div><div class="cf-sources">{page_links}</div></li>''')
        if profile.get('photo'):
            assert re.fullmatch(r'images/people/[a-z_0-9.-]+', profile['photo'])
            assert profile['photo_source'].startswith('https://')
            portrait = (f'<a class="cf-photo" {EXT} href="{esc(profile["photo_source"])}" aria-label="Portrait credit for {name}">'
                        f'<img src="/{profile["photo"]}" alt="" width="112" height="136"><span>Photo credit ↗</span></a>')
        else:
            initials = ''.join(x[0] for x in (name.split()[0], name.split()[-1]))
            portrait = f'<div class="cf-monogram" aria-hidden="true">{initials}</div>'
        sections = [('chronology','time','Timeline',len(ordered)),
                    ('references','links','Connections',len(peers)), ('exhibits','book','Exhibits',len(register))]
        if inquiry:
            sections.insert(1, (report['id'], 'pin', esc(report['tab']), None))
        tabs = ''
        for target, symbol, label, count in sections:
            badge = f' <span>{count}</span>' if count is not None else ''
            tabs += f'<a href="#{target}" data-panel="{target}">{icon(symbol)}{label}{badge}</a>'
        reviews = ''
        if related[person]:
            items = ''.join(f'<li><a href="/fact-checks/{i}/">{esc(titles[i])}</a></li>' for i in related[person])
            reviews = f'<aside class="cf-related"><h2>Related analysis</h2><ul>{items}</ul></aside>'
        guide = ''
        if 'flight_review' in f:
            review = f['flight_review']
            log = records[review['log']]
            assert set(review['log_pages']) <= citations[log['url']].keys()
            pages = ''.join(cite(log, p, f'Log p. {p}') for p in review['log_pages'])
            checks = ''.join(f'<div class="cf-sources">{sources(r)}</div>' for r in review['comparisons'])
            testimony = records[review['testimony']]
            assert 122 in testimony['also'] and 125 in testimony['also']
            guide = (f'<aside class="cf-flight-guide"><h3>Reading the flight log</h3>'
                     f'<p>{esc(review["key"])} {cite(testimony, 122)} {cite(testimony, 125, "p. 125")}</p>'
                     f'<div class="cf-sources">{pages}</div>'
                     f'<details><summary>Search scope and limits</summary><p>{esc(review["scope"])}</p>'
                     f'{checks}</details></aside>')
        directory.append((name, f'<li><a href="{path}"><span>OWL / {number}</span><b>{name}</b><small>{subject}</small>{icon("arrow")}</a></li>'))
        brief = f'''<article class="case-file" data-person="{person}" data-path="{path}">
<div class="cf-toolbar"><a href="/people/">All case files</a><span>OWL &nbsp; / &nbsp; File {number} of {len(files)}</span>
<a class="cf-full" href="{path}">Full page {icon('arrow')}</a>
<button type="button" data-print hidden>{icon('print')} Print</button></div>
<header class="cf-header">{portrait}<div><p class="cf-subject">{subject}</p>
<h1 id="dos-name">{name}</h1><p class="cf-lead">{esc(f['lead'])} {sources(primary)}</p>
<p class="cf-limit">{esc(f['limit'])}{limit_ref}</p></div></header>
<p class="cf-scope">This file describes the cited records. A reference to a person, standing alone, establishes no wrongdoing.</p>
<nav class="cf-tabs" aria-label="File sections">{tabs}</nav>
<div class="cf-panel" id="chronology" data-nosnippet>
<div class="cf-section-head"><h2>Record chronology</h2><label class="cf-filter" hidden>{icon("search")}<input type="search" placeholder="Filter entries" aria-label="Filter timeline by date, text or document"></label></div>
<p class="cf-explain">Dates refer to the record or event described. A proposed date does not establish attendance. Undated records appear last.</p>
{guide}<p class="cf-results" role="status"></p>
<ol class="cf-timeline">{''.join(timeline)}</ol></div>
{inquiry}<div class="cf-panel" id="references" data-nosnippet>
<h2>Documented references</h2><p class="cf-explain">Each entry states how the two names appear in the record. Select a name to open the corresponding file. The same source may support several entries.</p>
<ul class="cf-references">{''.join(connections)}</ul></div>
<div class="cf-panel" id="exhibits"><h2>Exhibit register</h2>
<p class="cf-explain">Exhibit numbers identify individual files. A House scan opens the stamped page in the committee’s Dropbox. Its page number counts from the start of the released document. PDF links use the viewer’s numbering. Some Justice Department files require age verification. If a viewer resets, go to the indicated page.</p>
<ol class="cf-register">{''.join(register)}</ol></div>
{reviews}
<p class="cf-method">Selected public records only. OWL used AI to summarize sampled documents and matched excerpts against machine-read text. Transcription errors are possible. Consult the linked original before relying on a passage. <a href="/sources/">Research methods</a></p>
</article>'''
        save(path, f'{profile["name"]} — OWL research file {number}', f'{f["subject"]}. Review the chronology, cross-references and cited documents in OWL’s public records file for {profile["name"]}.',brief,True,
             '20261223f' if inquiry else ASSET_VERSION)
    listing = '<h1>Case file directory</h1><p>Independent research files for the 43 people in OWL’s index. Select a name to examine the record, its limits and the source documents.</p>'
    listing += '<ul class="cf-directory">' + ''.join(html for _,html in sorted(directory)) + '</ul>'
    save('/people/', 'Epstein records by person', 'A directory of OWL’s 43 public research files, with document timelines, cross-references and exhibit registers.',listing)
