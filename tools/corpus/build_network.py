#!/usr/bin/env python3
"""Build data/network.json: emails that name two tracked people, and emails per year for each person.

Usage (from the repo root):  python3 -I tools/corpus/build_network.py
Only documents the index labels as emails are used. Left out on purpose: Epstein (he is in
nearly all of them) and the people in SKIP, whose presentation has not been decided.
"""
import collections
import itertools
import json
import os
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DB = Path(os.environ.get('OWL_CORPUS', ROOT.parent / 'owl-work' / 'corpus')) / 'full_text_corpus.db'
SKIP = {'epstein', 'dubin_celina', 'kellen', 'marcinkova', 'shuliak', 'dubin_eva'}
MIN_SHARED = 3


def main():
    people = json.loads((ROOT / 'data' / 'corpus-findings.json').read_text(encoding='utf-8'))['people']
    con = sqlite3.connect(f'file:{DB.as_posix()}?mode=ro', uri=True)
    docs, years, year_of = {}, {}, {}
    for pid, info in people.items():
        if pid in SKIP:
            continue
        q = ' OR '.join(f'"{p}"' for p in info['query'].split(' OR '))
        rows = con.execute('select distinct d.efta_number, d.email_date from pages_fts '
                           'join pages p on p.id = pages_fts.rowid join documents d on d.efta_number = p.efta_number '
                           'join document_classification k on k.efta_number = d.efta_number '
                           "where pages_fts match ? and k.doc_type like 'email%'", (q,)).fetchall()
        docs[pid] = {r[0] for r in rows}
        dated = {r[0]: int(r[1][:4]) for r in rows if r[1] and r[1][:4].isdigit() and 1995 <= int(r[1][:4]) <= 2025}
        year_of.update(dated)
        count = collections.Counter(dated.values())
        years[pid] = {str(y): n for y, n in sorted(count.items())}
    links = []
    for a, b in itertools.combinations(sorted(docs), 2):
        both = docs[a] & docs[b]
        if len(both) >= MIN_SHARED:
            by_year = collections.Counter(year_of[d] for d in both if d in year_of)
            links.append([a, b, len(both), {str(y): n for y, n in sorted(by_year.items())}])
    links.sort(key=lambda x: -x[2])
    out = {'method': 'Counts of documents labelled as emails in a third-party index of the DOJ release '
                     '(rhowardstone/Epstein-research-data v6) whose text contains both names. Copies of the same email count '
                     'separately, and forwarded news articles count too. Sharing an email is not evidence of a relationship or of wrongdoing.',
           'min_shared': MIN_SHARED, 'emails': {k: len(v) for k, v in docs.items()}, 'years': years, 'links': links}
    (ROOT / 'data' / 'network.json').write_text(json.dumps(out, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    print(len(docs), 'people', len(links), 'links'); print([x[:3] for x in links[:10]]); print(years.get('musk'))


if __name__ == '__main__':
    main()
