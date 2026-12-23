#!/usr/bin/env python3
"""Build data/document-reads.json (public) from the private reads/findings.json.

Anything on hold is left out of the public file and written, with the reason, to
reads/review.html (private) so a person can look it over. To release something after
review, edit HOLD_PACKS / HOLD_KIND below or add document ids to RELEASED, then rerun.

Usage (from the repo root):  python3 -I tools/corpus/export_site.py
"""
import html
import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
READS = Path(os.environ.get('OWL_READS', ROOT.parent / 'owl-work' / 'reads'))

TOPICS = {
    't_npa': 'The non-prosecution agreement',
    't_custody2008': 'The Florida jail term and work release',
    't_prosecution2019': 'The 2019 federal case',
    't_mcc': 'Detention and death at MCC New York',
    't_bank': 'Bank compliance reviews',
    't_trusts': 'Trusts, companies and money movement',
    't_properties': 'The island, the ranch and the houses',
    't_press': 'Press strategy',
    't_depo': 'Depositions',
    't_fbi302_a': 'FBI interview reports, sample A',
    't_fbi302_b': 'FBI interview reports, sample B',
    't_fbi_ec': 'FBI internal records',
    't_grandjury': 'Grand jury material',
    't_hand': 'Handwritten notes',
    't_police': 'Police reports',
}
NEEDS_REVIEW = 'FBI, police, grand jury or witness material: needs a human read first'
UNDECIDED = 'Presentation not decided'
HOLD_PACKS = {
    't_fbi302_a': NEEDS_REVIEW, 't_fbi302_b': NEEDS_REVIEW, 't_fbi_ec': NEEDS_REVIEW,
    't_grandjury': NEEDS_REVIEW, 't_police': NEEDS_REVIEW, 't_hand': NEEDS_REVIEW, 't_depo': NEEDS_REVIEW,
    'kellen': UNDECIDED, 'marcinkova': UNDECIDED, 'shuliak': UNDECIDED, 'dubin_eva': UNDECIDED,
}
# Single items from these kinds of record are held even inside a released pack.
HOLD_KIND = re.compile(r'\bFBI\b|FD-302|police|grand jury|search warrant', re.I)
RELEASED = set()  # document ids a person has reviewed and cleared
# Notes corrected after a person or a second check opened the DOJ original.
NOTE_FIXES = {
    'EFTA02393469': 'The photo is not in the pack. The text index misreads the header year as 2015; the DOJ original shows 2013.',
}
FIELDS = ('doc', 'date', 'kind', 'from', 'to', 'summary', 'quote', 'note', 'url')


def main():
    found = json.loads((READS / 'findings.json').read_text(encoding='utf-8'))
    persons = json.loads((ROOT / 'data' / 'persons-database.json').read_text(encoding='utf-8'))['persons']
    names = {p['id']: p['name'] for p in persons}
    people, topics, held = {}, [], []
    order = [k for k in TOPICS if k in found] + [k for k in found if k not in TOPICS]
    for pack in order:
        v = found[pack]
        why = HOLD_PACKS.get(pack)
        if not why and pack not in names and pack not in TOPICS:
            why = 'Not a person the site tracks yet'
        keep = []
        for i in v['items']:
            if i['doc'] in NOTE_FIXES:
                i['note'] = NOTE_FIXES[i['doc']]
            reason = why or (NEEDS_REVIEW if HOLD_KIND.search(i['kind'] or '') else None)
            if reason and i['doc'] not in RELEASED:
                held.append((pack, names.get(pack) or TOPICS.get(pack) or pack, reason, i))
            else:
                url = i.get('url') or ''
                keep.append({k: i[k] for k in FIELDS if i.get(k) and (k != 'url' or url.startswith('https://www.justice.gov/'))})
        if not keep:
            continue
        # Overviews and caveats describe the whole pack, including held items, so the
        # public file carries only counts for person packs that have something held.
        entry = {'docs_read': v['docs_read'], 'held': len(v['items']) - len(keep), 'items': keep}
        if not entry['held']:
            entry['overview'] = v['overview']
            entry['caveats'] = v.get('caveats') or ''
        if pack in TOPICS:
            topics.append({'id': pack, 'title': TOPICS[pack], **entry})
        else:
            people[pack] = entry
    out = {
        'method': 'AI readers read a random sample of documents on each person or topic and wrote these summaries. '
                  'Each quote was machine-checked against the text of its document, and a second AI pass checked dates and privacy. '
                  'The text comes from a third-party index of the DOJ release and can contain scanning errors. Open the DOJ original before relying on a line.',
        'people': people, 'topics': topics,
    }
    (ROOT / 'data' / 'document-reads.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')

    e = lambda s: html.escape(str(s or ''))
    rows, last = [], None
    for pack, name, reason, i in held:
        if pack != last:
            rows.append(f'<h2>{e(name)}</h2><p><b>{e(reason)}</b></p>')
            last = pack
        ref = f'<a href="{e(i["url"])}">{e(i["doc"])}</a>' if i.get('url') else e(i['doc'])
        rows.append(f'<article><p>{ref} | {e(i["date"])} | {e(i["kind"])} | {e(i["from"])} &rarr; {e(i["to"])}</p>'
                    f'<p>{e(i["summary"])}</p><blockquote>{e(i["quote"])}</blockquote><p><i>{e(i.get("note"))}</i></p></article>')
    (READS / 'review.html').write_text('<!doctype html><meta charset="utf-8"><title>Held findings (private)</title>'
        '<style>body{font:16px/1.5 system-ui;max-width:52rem;margin:2rem auto;padding:0 1rem}article{border-top:1px solid #bbb;padding:.5rem 0}</style>'
        f'<h1>{len(held)} held findings</h1><p>Private. Do not publish this file.</p>' + ''.join(rows), encoding='utf-8')
    shown = sum(len(v['items']) for v in people.values()) + sum(len(t['items']) for t in topics)
    print(f'{shown} shown ({len(people)} people, {len(topics)} topics), {len(held)} held, {shown + len(held)} total')


if __name__ == '__main__':
    main()
