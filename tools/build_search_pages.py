"""Build OWL's public reading pages from already published JSON.

Run python tools/build_search_pages.py after editing the public data.
No network, crawler detection, credentials or access to underlying documents.
"""
import json
import re
import runpy
from collections import Counter
from datetime import date
from html import escape
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://owl.phosphor-os.org'
SEAL = '/assets/owl-civic-seal.jpg'
VERSION = '20261222h'
NAV = {'/fact-checks/': 'Fact checks', '/archive/': 'Archive', '/connections/': 'Connections',
       '/timeline/': 'Timeline', '/sources/': 'Sources'}
LABELS = {'documented': 'Documented', 'partly': 'Mixed', 'unproven': 'Unproven', 'false': 'False'}
# Neutral, hand-edited search titles. Names and allegations in the claim under
# review are never automatically used for headlines or sharing previews.
TITLES = {
    'immunity': 'Scope of the 2007 Florida agreement',
    'victim-notice': 'Notice to victims before execution of the agreement',
    'work-release': 'Authority for Epstein’s work release',
    'intelligence': 'Alleged direction by an intelligence service',
    'passport': 'The Austrian passport and evidence of use',
    'blackmail-cameras': 'Concealed cameras and alleged blackmail',
    'harvard-gift': 'Amount of the founding gift to Harvard',
    'academic-access': 'University access after the 2008 conviction',
    'bank-risk': 'Notice of risk to bank compliance personnel',
    'fees': 'Accounting for payments by Leon Black',
    'client-list': 'Existence of an authenticated client list',
    'page-gap': 'The difference between collected and released page totals',
    'logs': 'Counting flight segments and island visits',
    'musk-island': 'Elon Musk’s correspondence and proposed island travel',
    'trump-plane': 'Donald Trump’s inclusion in aircraft passenger records',
    'trump-345': 'The asserted count of 345 island visits by Donald Trump',
    'birthday-letter': 'Authorship of the disputed birthday album page',
    'clinton-island': 'Disputed accounts of Bill Clinton’s island travel',
    'gates-drafts': 'Evidentiary value of Epstein’s drafts concerning Bill Gates',
    'nassar-letter': 'Authentication of the letter addressed to Larry Nassar',
    'temple': 'Intended and actual use of the striped island building',
    'tunnels': 'Evidence of a continuous underground route',
    'sulfuric-acid': 'The December 2018 sulfuric acid requisition',
    'island-bones': 'The purported announcement of human remains on the island',
    'zorro-graves': 'Status of the Zorro Ranch burial allegation',
    'dna-ranch': 'Evidence concerning the proposal attributed to Epstein at Zorro Ranch',
    'watch': 'Custodial supervision in effect on August 10, 2019',
    'jail-rounds': 'Required rounds and the accuracy of custody records',
    'camera-failure': 'Extent of the recording failure at MCC New York',
    'orange': 'Identification of the orange figure in surveillance footage',
    'missing-minute': 'The 62-second interval in the public jail recording',
    'will': 'Execution of the will and disposition of the residuary estate',
    'fractures': 'Significance of the reported hyoid fracture',
    'murdered': 'Official determination and competing accounts of Epstein’s death',
    '4chan-death': 'Chronology of the anonymous report of Epstein’s death',
    'alive': 'Authentication of the Tel Aviv image and Fortnite account',
    'pol': 'Chronology of Epstein’s contact with Christopher Poole',
    'maxwellhill': 'Attribution of the MaxwellHill account',
    'pizza': 'Interpretation of references to pizza in the correspondence',
    'jerky': 'Context of references to jerky in the correspondence',
    'cannibalism': 'Verification of allegations in publicly submitted material',
    'fake-photos': 'Provenance of eight disputed photographs',
    'jonbenet-ramsey-photo': 'Identification of the woman in the JonBenét Ramsey photograph',
}


def read(name):
    return json.loads((ROOT / 'data' / (name + '.json')).read_text(encoding='utf-8-sig'))


data = read('claims')
archive = read('archive')
network = read('network')
sources = read('source-index')
published = date.fromisoformat(data['updated'])
claims = {c['id']: c for c in data['claims']}
videos = {v['id']: v for v in data['videos']}
assert claims.keys() == TITLES.keys()
assert {key for t in data['threads'] for key in t['ids']} == claims.keys()
assert all(re.fullmatch('[a-z0-9-]+', key) for key in claims)
assert len(data['claims']) == len(claims)
pages = {}


def path(key):
    return '/fact-checks/' + key + '/'


def link(url, title):
    u = urlsplit(url)
    if u.scheme != 'https' or not u.hostname or u.username or u.password:
        raise ValueError('Source must have a public HTTPS URL')
    return f'<a href="{escape(url)}">{escape(title)}</a>'


def stamp(n):
    mins, sec = divmod(int(n), 60)
    hr, mins = divmod(mins, 60)
    return (str(hr) + ':' if hr else '') + f'{mins:02}:{sec:02}'


def tag(c):
    return f'<span class="rating tone-{c["status"]}">{LABELS[c["status"]]}</span>'


def item(key):
    c = claims[key]
    return (f'<li><a class="check-line" href="{path(key)}"><span><b>{escape(TITLES[key])}</b>'
            f'<small>{escape(c["answer"])}</small></span><span aria-hidden="true" class="row-link"><svg viewBox="0 0 24 24"><path d="M2.75 12h18.5m-6.5-6.5 6.5 6.5-6.5 6.5"/></svg></span></a></li>')


def meta(route, title, description, kind='CollectionPage', citations=None):
    url, logo = BASE + route, BASE + SEAL
    page_title = title + ' | OWL'
    article = kind == 'Article'
    home = route == '/'
    org = {'@type': 'Organization', '@id': BASE + '/#publisher', 'name': 'OWL',
           'url': BASE + '/', 'logo': logo}
    site = {'@type': 'WebSite', '@id': BASE + '/#website', 'name': 'OWL',
            'alternateName': 'OWL Epstein Records Index', 'url': BASE + '/',
            'publisher': {'@id': org['@id']}, 'inLanguage': 'en'}
    node = {'@type': 'WebPage' if article else kind, 'name': title, '@id': url + '#webpage',
            'url': url, 'description': description, 'inLanguage': 'en', 'isPartOf': {'@id': site['@id']}}
    graph = [org, site, node]
    if not home:
        crumbs = [('OWL', '/')]
        if route.startswith('/people/') and route != '/people/':
            crumbs.append(('Case files', '/people/'))
        if article:
            crumbs.append(('Fact checks', '/fact-checks/'))
        crumbs.append((title, route))
        node['breadcrumb'] = {'@id': url + '#breadcrumbs'}
        graph.append({'@type': 'BreadcrumbList', '@id': url + '#breadcrumbs',
                      'itemListElement': [{'@type': 'ListItem', 'position': i, 'name': name, 'item': BASE + p}
                                          for i, (name, p) in enumerate(crumbs, 1)]})
    if article:
        graph.append({'@type': 'Article', '@id': url + '#review', 'headline': title,
                      'author': {'@id': org['@id']}, 'publisher': {'@id': org['@id']},
                      'mainEntityOfPage': {'@id': node['@id']}, 'description': description,
                      'inLanguage': 'en', 'citation': citations, 'isAccessibleForFree': True})
    structured = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False,
                            separators=(',', ':')).replace('<', r'\u003c')
    pages[route] = title
    return f'''<title>{escape(page_title)}</title>
<meta name="description" content="{escape(description)}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#0b162b">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="icon" type="image/jpeg" href="{SEAL}">
<meta property="og:site_name" content="OWL">
<meta property="og:type" content="{'article' if article else 'website'}">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{escape(page_title)}">
<meta property="og:description" content="{escape(description)}">
<meta property="og:image" content="{logo}">
<meta property="og:image:width" content="1024">
<meta property="og:image:height" content="1024">
<meta property="og:image:alt" content="OWL seal with an owl and the scales of justice">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="{escape(page_title)}">
<meta name="twitter:description" content="{escape(description)}">
<meta name="twitter:image" content="{logo}">
<script type="application/ld+json">{structured}</script>'''


def page(route, title, description, body, section, citations=None):
    article = bool(citations)
    active = '/fact-checks/' if article else route
    nav = ''.join('<a href="' + url + '"' + (' aria-current="page"' if url == active else '') +
                  '>' + name + '</a>' for url, name in NAV.items())
    crumb = '<a href="/">OWL</a> / '
    if article:
        crumb += '<a href="/fact-checks/">Fact checks</a> / '
    crumb += escape(section)
    output = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{meta(route, title, description, 'Article' if article else 'CollectionPage', citations)}
<link rel="preload" as="font" type="font/woff2" href="/assets/type/newsreader.woff2" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="/assets/type/geist.woff2" crossorigin>
<link rel="stylesheet" href="/css/site.css?v={VERSION}">
<link rel="stylesheet" href="/css/reading.css?v={VERSION}">
</head>
<body class="reading">
<a class="skip" href="#main">Skip to content</a>
<header class="mast"><div class="wrap">
  <a class="bar-name" href="/" aria-label="OWL home"><img class="seal" src="{SEAL}" alt="" width="52" height="52">OWL</a>
  <nav aria-label="Reading guides">{nav}</nav><a class="back" href="/">Interactive index ↗</a>
</div></header>
<main id="main" class="wrap">
  <div class="trail">{crumb}</div>
  <h1>{escape(title)}</h1>
{body}
</main>
<footer class="wrap"><a href="/">OWL Epstein records index</a><a href="/sources/">Method and corrections</a>
<p>OWL conducts independent research on public records. Its assessments carry no judicial authority and do not constitute legal advice.</p></footer>
</body>
</html>
'''
    target = ROOT / route.strip('/') / 'index.html'
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(re.sub(r" +\n", "\n", output), encoding='utf8', newline='\n')

def review(key, c):
    refs = []
    for s in c['sources']:
        byline = s.get('outlet') or ('DOJ library · ' + s['doc'])
        refs.append(f'<li>{link(s["url"], s["title"])}<small>{escape(byline)}</small></li>')
    clips = []
    for clip in c['clips']:
        v = videos[clip['video']]
        assert 0 <= clip['at'] < v['seconds']
        url = f'https://www.youtube.com/watch?v={v["id"]}&t={clip["at"]}s'
        text = v['channel'] + ' · ' + stamp(clip['at'])
        clips.append(f'<li>{link(url, text)}<small>{escape(clip["note"])}</small></li>')
    video_box = ''
    if clips:
        video_box = f'''<div data-nosnippet><h2>Video references</h2>
<p class="muted">Citations identify where a proposition was discussed or disputed. Times are approximate.</p>
<ul class="refs">{''.join(clips)}</ul></div>'''
    record = ''.join(f'<p>{escape(x)}</p>' for x in c['shows'])
    related = ''.join(item(i) for i in c['related'])
    description = c['answer']
    body = f'''<div class="by">Record analysis by OWL <span>·</span> <time datetime="{published}">{published:%B %d, %Y}</time></div>
<div class="columns">
  <article>
    <div class="claim-box" data-nosnippet>
      <div class="label">Question presented</div>
      <p>{escape(c['claim'])}</p>
    </div>
    <h2>Short answer</h2>
    <p class="answer">{escape(c['answer'])}</p>
    <div class="label">OWL assessment of the claim {tag(c)}</div>
    <h2>Record and analysis</h2>{record}
    <h2>Limits of the evidence</h2><p>{escape(c['gap'])}</p>
    <a class="go" href="/#claim-{key}">Open in the interactive index →</a>
  </article>
  <aside>
    <h2>Authorities and sources</h2><ol class="refs">{''.join(refs)}</ol>
    {video_box}
    <a href="/sources/#ratings">Basis for OWL’s assessments</a>
  </aside>
</div>
<h2>Related issues</h2><ul class="checks">{related}</ul>'''
    page(path(key), TITLES[key], description, body, c['topic'], [s['url'] for s in c['sources']])


def directory():
    totals = Counter(c['status'] for c in claims.values())
    refs = {s['url'] for c in claims.values() for s in c['sources']}
    counts = ''.join(f'<span class="rating tone-{key}">{totals[key]} {text}</span>' for key, text in LABELS.items())
    menu, groups = [], []
    for i, t in enumerate(data['threads'], 1):
        menu.append(f'<a href="#group-{i}">{escape(t["label"])}</a>')
        rows = ''.join(item(k) for k in t['ids'])
        groups.append(f'''<div class="guide-group" id="group-{i}">
<div><div class="label">{escape(t["label"])}</div><h2>{escape(t["title"])}</h2>
<p>{escape(t["summary"])}</p></div><ul class="checks">{rows}</ul></div>''')
    intro = f'OWL examines {len(claims)} propositions in light of {len(refs)} sources. The issues concern the Florida agreement, travel, custodial supervision, financial transactions and the authenticity of images.'
    body = f'''<p class="intro">{intro}</p>
<div class="badges">{counts}</div>
<p class="muted">Each assessment counts once, irrespective of the number of subjects under which it appears.
<a href="/sources/#ratings">Assessment criteria</a></p>
<nav class="jump" aria-label="Topics">{''.join(menu)}</nav>
{''.join(groups)}
<a class="go" href="/#claims">Filter by video or rating →</a>'''
    page('/fact-checks/', 'Epstein files fact checks', intro, body, 'Fact checks')


def pair(label, value):
    return f'<div><b>{value:,}</b>{escape(label)}</div>'


def rows_table(heading, headings, rows):
    head = ''.join(f'<th scope="col">{escape(n)}</th>' for n in headings)
    body = []
    for label, *values in rows:
        cells = ''.join(f'<td>{n:,}</td>' for n in values)
        body.append(f'<tr><th scope="row">{escape(str(label))}</th>{cells}</tr>')
    return (f'<table><caption>{escape(heading)}</caption><thead><tr>{head}</tr></thead>'
            f'<tbody>{"".join(body)}</tbody></table>')


def archive_page():
    total, dated = archive['documents'], archive['dated']
    groups = [(title, sum(s['kinds'].get(k, [0])[0] for s in archive['sets'].values()))
              for k, title in archive['groups']]
    years = [(y, sum(items.values())) for y, items in sorted(archive['years'].items(), reverse=True)]
    assert sum(n for _, n in years) == dated and sum(n for _, n in groups) == total
    stats = pair('Documents', total) + pair('Dated', dated) + pair('Undated', total - dated)
    moments = ''.join(item(s) for s in ('page-gap','client-list','logs'))
    body = f'''<p class="intro">This inventory covers documents listed in a third-party index of Justice Department disclosures. A document may comprise several pages. The figures therefore cannot be compared directly with the Department’s published page totals.</p>
<div class="numbers">{stats}</div>
<div class="columns"><article>
{rows_table('Records by type',('Document type','Documents'), sorted(groups,key=lambda x: -x[1]))}
<h2>Scope and counting method</h2><p>{escape(archive["method"])}</p>
<p>The annual table uses the date attributed to each record, irrespective of its release date. It excludes undated records.</p>
<a class="go" href="/#archive">Explore by year and type →</a>
<h2>Related analyses</h2><ul class="checks">{moments}</ul>
</article><aside>
{rows_table('Dated records',('Year','Documents'),years)}
<p><a href="/data/archive.json">Download archive totals (JSON)</a></p>
<a href="/sources/">See the source guide</a>
</aside></div>'''
    page('/archive/', 'Epstein files archive by year and document type',
         f'Browse totals for {total:,} indexed DOJ documents by type and year. See what the count includes, how many are dated and why page totals differ.',
         body, 'Archive')


def network_page():
    floor = network['min_shared']
    people = {p['id']: p['name'] for p in read('persons-database')['persons']}
    ids = list(network['emails'])
    assert all(key in people for key in ids)
    links = network['links']
    years = sorted({y for key in ids for y in network['years'][key]}, reverse=True)
    yearly = [(year, sum(network['years'][key].get(year, 0) > 0 for key in ids),
               sum(by.get(year, 0) >= floor for _, _, _, by in links)) for year in years]
    assert all(a in ids and b in ids and n >= floor for a,b,n,_ in links)
    assert len({frozenset((a,b)) for a,b,_,_ in links}) == len(links)
    stats = pair('Tracked names', len(ids)) + pair('Name pairs',len(links)) + pair('Years',len(years))
    body = f'''<p class="intro">The map identifies references to two persons in the same email. A forwarded press account may supply both references. Their occurrence alone establishes neither personal contact nor misconduct.</p>
<div class="numbers">{stats}</div>
<div class="columns"><article>
<h2>Basis for inclusion</h2>
<p>Each point represents one person. Its size reflects the number of indexed emails naming that person. A line joins two names when at least {floor} emails in the selected period refer to both. Line weight and darkness increase with the number of such records.</p>
<p>Positions on the globe serve solely to separate names. They convey no information about residence, travel or location. Rotation changes the viewing angle only.</p>
<a class="go" href="/#connections">Explore the connections map →</a>
<h2>Effect of the reporting period</h2>
<p>A name may appear without a qualifying pair. Two shared references in one year and one in the next satisfy the three-record threshold only in the aggregate. The aggregate also includes undated records.</p>
<p>A pair may qualify in multiple years. Summing the annual counts would count that pair more than once.</p>
<h2>Scope of the index</h2>
<p>Epstein is excluded from the comparison because his name appears throughout the material. Other people can appear repeatedly through work, correspondence or press coverage.</p>
<p>{escape(network['method'])}</p>
<p><a href="/data/network.json">Download the public network totals (JSON)</a></p></article>
<aside>{rows_table('Globe totals by year',('Year','Names','Pairs'),yearly)}</aside></div>'''
    page('/connections/', 'Epstein email records and shared references',
         'Check the number of names and shared mentions by year. Learn what lines in OWL’s email network mean and why a shared mention cannot establish contact.',
         body, 'Connections')


def timeline_page():
    by_id = {s['id']: s for group in ('official_sources', 'credible_reporting', 'external_sources')
             for s in sources[group]}
    entries = []
    for event in sources['release_timeline']:
        s = by_id[event['source_id']]
        when = event['date']
        entries.append(f'''<li><time datetime="{when}">{when}</time><div>
<p>{escape(event['event'])}</p><small>{escape(event['confidence'])}</small>
{link(s["url"],s["title"])}</div></li>''')
    page('/timeline/', 'Epstein files release and litigation timeline',
         'Follow the DOJ and congressional releases, legal challenges and court decisions in date order. Each event links to its official record or reporting.',
         f'''<p class="intro">This chronology presents the disclosures and related proceedings in reverse date order. A complaint sets out a party’s allegations. An order resolves only the issues the court addresses. A stay may suspend enforcement pending review.</p>
<ol class="chronology">{''.join(entries)}</ol><a class="go" href="/archive/">See archive counts by year →</a>''',
         'Timeline')


def source_page():
    def refs(group):
        rows = []
        for s in sources[group]:
            if group == 'official_sources' and not urlsplit(s['url']).hostname.endswith('.gov'):
                continue
            by = s.get('agency') or s.get('outlet') or s.get('source_type') or ''
            rows.append(f'<li>{link(s["url"],s["title"])}<small>{escape(by)}</small></li>')
        return '<ul class="refs">' + ''.join(rows) + '</ul>'
    body = f'''<p class="intro">OWL gives priority to the underlying instrument, filing or judicial decision. Agency statements describe the agency’s position. Reporting supplies context and may identify material that warrants further examination.</p>
<div class="columns"><article>
<h2 id="ratings">Criteria for assessing claims</h2><p>{escape(data['method'])}</p>
<p>The filing of a complaint establishes that a party made an allegation. Its truth remains a separate question. Testimony records a witness’s account. A judicial finding reflects the court’s determination of a particular issue. OWL identifies the basis and limits of each assessment.</p>
<a class="go" href="/fact-checks/">Browse the evidence reviews →</a>
<h2>Selection and review of video commentary</h2><p>{escape(data['sample'])}</p>
<p>Video references identify statements under review, including objections and rebuttals. Each assessment rests on the records cited in that review. The search terms below define the sample.</p>
<ul data-nosnippet>{''.join('<li>'+escape(q)+'</li>' for q in data['queries'])}</ul>
<h2>Scope of the document index</h2><p>{escape(archive['method'])}</p>
<p><a href="https://github.com/rhowardstone/Epstein-research-data">Third-party document index</a> · <a href="https://epstein-docs.github.io/all-documents/">Independent document mirror</a> · <a href="/archive/">Archive totals</a> · <a href="/connections/">Email map methodology</a></p>
<h2>Corrections and privacy</h2>
<p>A request for correction should identify the public page, the disputed passage and a public authority or document identifier. Exclude personal contact information, identifying details of survivors and unpublished material.</p>
<a href="https://github.com/consigcody94/OWL-DOJ-Epstein-Analysis/issues">Open the public corrections tracker ↗</a>
</article><aside><h2>Official records</h2>{refs('official_sources')}<h2>Reporting</h2>{refs('credible_reporting')}</aside></div>'''
    page('/sources/', 'Epstein files sources and review methods',
         'Find DOJ records, congressional releases and reporting. See how OWL checks claims, selects video transcripts, counts documents and handles corrections.',
         body, 'Sources')

def homepage():
    file = ROOT / 'index.html'
    html = file.read_text(encoding='utf8')
    start, end = html.index('<title>'), html.index('<link rel="preload"')
    meta_block = meta('/', 'Jeffrey Epstein Files Archive and Fact Checks',
                      f'Search {archive["documents"]:,} indexed Epstein records and examine {len(claims)} claims in light of court decisions, public filings, flight logs and correspondence.')
    html = html[:start] + meta_block + '\n' + html[end:]
    reads = read('document-reads')
    people = read('persons-database')['persons']
    records = [reads['people'][p['id']] for p in people if p['id'] in reads['people']] + reads['topics']
    findings = {(i['doc'], i['summary']) for group in records for i in group['items']}
    for name, value in [('docs', archive['documents']), ('claims', len(claims)), ('people', len(people)),
                        ('findings', len(findings))]:
        html, n = re.subn(f'<b id="m-{name}">[^<]*</b>', f'<b id="m-{name}">{value:,}</b>', html)
        assert n == 1
    cards = []
    for key in ['jail-rounds', 'immunity', 'tunnels', 'harvard-gift']:
        c = claims[key]
        total = len(c['sources'])
        cards.append(f'''      <a class="brief-row" href="{path(key)}"><span class="headline" data-nosnippet>{escape(c['title'])}</span>
        {tag(c)}<span>{total} source{'s' if total != 1 else ''}</span>
        <span>{escape(c['topic'])}</span><span aria-hidden="true" class="row-link"><svg viewBox="0 0 24 24"><path d="M2.75 12h18.5m-6.5-6.5 6.5 6.5-6.5 6.5"/></svg></span></a>''')
    start = html.index('<div id="brief-items">')
    end = html.index('    <div class="overview-foot">', start)
    html = html[:start] + '<div id="brief-items">\n' + '\n'.join(cards) + '\n    </div>\n' + html[end:]
    file.write_text(html, encoding='utf8', newline='\n')


if __name__ == '__main__':
    homepage()
    directory()
    archive_page()
    timeline_page()
    source_page()
    network_page()
    # Loading by path also supports the isolated build (python -I).
    build_cases = runpy.run_path(str(ROOT / "tools/case_files.py"))["build_cases"]
    build_cases(read, meta, TITLES)
    # The places library has a standalone, server-readable page. Its embedded viewers stay out of the sitemap.
    places = (ROOT / "places/index.html").read_text(encoding="utf8")
    assert f'rel="canonical" href="{BASE}/places/"' in places
    pages["/places/"] = "Historical 3D reconstructions"
    for key, claim in claims.items():
        review(key, claim)
    # No made-up lastmod values. Only the canonical reading pages go in the sitemap.
    urls = [f'  <url><loc>{BASE}{p}</loc></url>' for p in pages]
    xml = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', *urls, '</urlset>']
    (ROOT / 'sitemap.xml').write_text('\n'.join(xml) + '\n', encoding='utf8', newline='\n')
    print(f'Built {len(pages)} canonical pages including {len(claims)} evidence reviews.')
