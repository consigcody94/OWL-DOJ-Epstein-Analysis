"""Build OWL's public reading pages from already published JSON.

Run python tools/build_search_pages.py after editing the public data.
No network, crawler detection, credentials or access to underlying documents.
"""
import json
import re
from collections import Counter
from datetime import date
from html import escape
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://owl.phosphor-os.org'
SEAL = '/assets/owl-civic-seal.jpg'
VERSION = '20261222g'
NAV = {'/fact-checks/': 'Fact checks', '/archive/': 'Archive', '/connections/': 'Connections',
       '/timeline/': 'Timeline', '/sources/': 'Sources'}
LABELS = {'documented': 'Documented', 'partly': 'Mixed', 'unproven': 'Unproven', 'false': 'False'}
# Neutral, hand-edited search titles. Names and allegations in the claim under
# review are never automatically used for headlines or sharing previews.
TITLES = {
    'jonbenet-ramsey-photo': 'Who is behind JonBenét Ramsey in the bouquet photo?',
    'immunity': 'Who did Epstein’s Florida plea deal protect?',
    'victim-notice': 'Were victims consulted about Epstein’s Florida deal?',
    'work-release': 'Who approved Epstein’s work release in Florida?',
    'intelligence': 'The source of the Epstein intelligence claim',
    'passport': 'What did prosecutors say about Epstein’s second passport?',
    'blackmail-cameras': 'What the Epstein camera email establishes',
    'harvard-gift': 'How much did Epstein give Harvard’s research program?',
    'academic-access': 'Epstein’s visits to Harvard after his conviction',
    'bank-risk': 'When did bank staff flag Epstein as high risk?',
    'fees': 'Why do the totals for Leon Black’s payments differ?',
    'client-list': 'Is there a verified Epstein client list?',
    'page-gap': 'Why do the Epstein files page totals differ?',
    'logs': 'How to read Epstein’s flight logs and count trips',
    'musk-island': 'Elon Musk and Epstein’s island invitation records',
    'trump-plane': 'What do Epstein’s flight records show about Trump?',
    'trump-345': 'Checking the viral 345 figure against flight logs',
    'birthday-letter': 'Why the Epstein birthday note’s authorship is disputed',
    'clinton-island': 'Bill Clinton and Little St. James travel accounts',
    'gates-drafts': 'What Epstein’s draft emails about Bill Gates show',
    'nassar-letter': 'How DOJ assessed the letter addressed to Larry Nassar',
    'temple': 'The striped building on Little St. James in planning records',
    'tunnels': 'What do the Little St. James videos show about tunnels?',
    'sulfuric-acid': 'Epstein’s island water plant and the sulfuric acid order',
    'island-bones': 'How a false island discovery story spread',
    'zorro-graves': 'What did New Mexico confirm about the Zorro Ranch search?',
    'dna-ranch': 'What reporting established about Epstein’s ranch proposal',
    'watch': 'When did Epstein’s suicide watch end?',
    'jail-rounds': 'Missed checks at the jail on the night Epstein died',
    'camera-failure': 'Which jail cameras recorded the night Epstein died?',
    'orange': 'The orange shape in the Epstein jail footage',
    'missing-minute': 'The missing minute in the Epstein jail video',
    'will': 'When did Jeffrey Epstein sign his will?',
    'fractures': 'What can the reported hyoid fracture establish?',
    'murdered': 'What was the official finding on Epstein’s death?',
    '4chan-death': 'When did the 4chan post about Epstein appear?',
    'alive': 'Checking the viral Tel Aviv image and Fortnite account',
    'pol': 'What the Epstein emails show about 4chan’s history',
    'maxwellhill': 'What is known about the MaxwellHill account?',
    'pizza': 'How to interpret the pizza references in Epstein’s emails',
    'jerky': 'What the surrounding emails say about jerky',
    'cannibalism': 'Unverified reports in the Epstein files',
    'fake-photos': 'How eight viral Epstein images were checked',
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
            f'<small>{escape(c["answer"])}</small></span><span aria-hidden="true">→</span></a></li>')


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
<meta name="theme-color" content="#070f1c">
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
<p>Independent public records research. A name in a record alone establishes no wrongdoing.</p></footer>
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
        video_box = f'''<div data-nosnippet><h2>Watch in context</h2>
<p class="muted">These clips show how the claim circulated. Timestamps are approximate.</p>
<ul class="refs">{''.join(clips)}</ul></div>'''
    record = ''.join(f'<p>{escape(x)}</p>' for x in c['shows'])
    related = ''.join(item(i) for i in c['related'])
    description = c['answer'] + ' Read the evidence and its limits in OWL’s review of the Epstein files.'
    body = f'''<p class="answer">{escape(c['answer'])}</p>
<div class="by">Reviewed by OWL <span>·</span> <time datetime="{published}">{published:%B %d, %Y}</time></div>
<div class="columns">
  <article>
    <div class="claim-box" data-nosnippet>
      <div class="label">Claim under review {tag(c)}</div>
      <p>{escape(c['claim'])}</p>
    </div>
    <h2>What the records show</h2>{record}
    <h2>Where the evidence stops</h2><p>{escape(c['gap'])}</p>
    <a class="go" href="/#claim-{key}">Open in the interactive index →</a>
  </article>
  <aside>
    <h2>Check the sources</h2><ol class="refs">{''.join(refs)}</ol>
    {video_box}
    <a href="/sources/#ratings">How OWL assigns ratings</a>
  </aside>
</div>
<h2>Related questions</h2><ul class="checks">{related}</ul>'''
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
    intro = f'Explore {len(claims)} checks against {len(refs)} sources, covering the Florida plea deal, flight logs, jail video, financial records and viral images.'
    body = f'''<p class="intro">{intro}</p>
<div class="badges">{counts}</div>
<p class="muted">A check may appear in more than one topic. Each counts once in the totals.
<a href="/sources/#ratings">How ratings work</a></p>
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
    body = f'''<p class="intro">How many documents are in the public Epstein files? OWL counts documents in a third-party index of Justice Department releases. A single document can contain many pages.</p>
<div class="numbers">{stats}</div>
<div class="columns"><article>
{rows_table('Records by type',('Document type','Documents'), sorted(groups,key=lambda x: -x[1]))}
<h2>How to read these counts</h2><p>{escape(archive["method"])}</p>
<p>The year table omits undated documents. Its dates describe the records themselves. A release can contain documents spanning decades.</p>
<a class="go" href="/#archive">Explore by year and type →</a>
<h2>Questions about the records</h2><ul class="checks">{moments}</ul>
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
    body = f'''<p class="intro">The globe maps names that appear in the same email records. A link can come from a forwarded news story. It does not establish personal contact or wrongdoing.</p>
<div class="numbers">{stats}</div>
<div class="columns"><article>
<h2>What does a line mean?</h2>
<p>Each dot represents one tracked person. Larger dots mean more indexed emails mention that person. A line appears when at least {floor} emails mention both names in the selected period. Brighter lines indicate more shared mentions.</p>
<p>Positions separate the dots on the sphere. They carry no geographic information. Dragging the globe changes the viewing angle. Choosing a year changes which records count.</p>
<a class="go" href="/#connections">Explore the connections map →</a>
<h2>What changes when you choose a year?</h2>
<p>A person with just one mention can appear without a line. A pair with two mentions in one year and one the following year appears in the combined view only. The combined view also includes undated records.</p>
<p>The same pair can appear in several years. Adding yearly counts would count some pairs more than once.</p>
<h2>Scope of the index</h2>
<p>Epstein is excluded from the comparison because his name appears throughout the material. Other people can appear repeatedly through work, correspondence or press coverage.</p>
<p>{escape(network['method'])}</p>
<p><a href="/data/network.json">Download the public network totals (JSON)</a></p></article>
<aside>{rows_table('Globe totals by year',('Year','Names','Pairs'),yearly)}</aside></div>'''
    page('/connections/', 'How to read the Epstein email connections map',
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
         f'''<p class="intro">Follow the public releases and disputes over access, newest first. A complaint records what a party alleges. Only a ruling tells you what a court decided.</p>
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
    body = f'''<p class="intro">Start with the issuing agency or court. Use reporting to follow events, then check the underlying filing or document before drawing a conclusion.</p>
<div class="columns"><article>
<h2 id="ratings">How OWL checks claims</h2><p>{escape(data['method'])}</p>
<p>A filing establishes what was filed. Allegations in a complaint and statements repeated in an email still require independent evidence. Every review links to its sources and explains what remains uncertain.</p>
<a class="go" href="/fact-checks/">Browse the evidence reviews →</a>
<h2>How videos were selected</h2><p>{escape(data['sample'])}</p>
<p>A video is a starting point for a question. The assessments rely on the sources linked in each check. The following search terms defined the sample.</p>
<ul data-nosnippet>{''.join('<li>'+escape(q)+'</li>' for q in data['queries'])}</ul>
<h2>How the archive was counted</h2><p>{escape(archive['method'])}</p>
<p><a href="https://github.com/rhowardstone/Epstein-research-data">Third-party document index</a> · <a href="https://epstein-docs.github.io/all-documents/">Independent document mirror</a> · <a href="/archive/">Archive totals</a> · <a href="/connections/">Email map methodology</a></p>
<h2>Corrections and privacy</h2>
<p>OWL is an independent research project. To suggest a correction, include the public page URL, the passage in question and a public source or document identifier. Leave out private contact details, identifying information about survivors and unpublished records.</p>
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
                      f'Search {archive["documents"]:,} indexed Epstein records. Review flight logs, compare email mentions and check {len(claims)} claims against court filings and public sources.')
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
        <span>{escape(c['topic'])}</span><span aria-hidden="true">→</span></a>''')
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
