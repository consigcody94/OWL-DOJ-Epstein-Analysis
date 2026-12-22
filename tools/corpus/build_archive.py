#!/usr/bin/env python3
"""Build data/archive.json: totals for the whole published release. Counts only, never text.

Usage (from the repo root):  python3 -I tools/corpus/build_archive.py
Labels, dates and redaction counts come from the third-party index, not from OWL.
"""
import collections
import json
import os
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DB = Path(os.environ.get('OWL_CORPUS', ROOT.parent / 'owl-work' / 'corpus')) / 'full_text_corpus.db'
GROUPS = [('email', 'Emails and messages'), ('court', 'Court and legal'), ('money', 'Money and property'),
          ('travel', 'Travel, calendars and phones'), ('image', 'Photos and scans'), ('police', 'FBI and police'), ('other', 'Everything else')]
KIND = {'court_filing': 'court', 'legal_document': 'court', 'deposition': 'court', 'plea_agreement': 'court', 'transcript': 'court',
        'financial': 'money', 'property_record': 'money', 'corporate_doc': 'money', 'travel_record': 'travel', 'calendar': 'travel',
        'passport': 'travel', 'phone_record': 'travel', 'contact_info': 'travel', 'photograph': 'image', 'scan': 'image', 'handwritten': 'image',
        'fbi_report': 'police', 'fbi_302': 'police', 'police_report': 'police'}


def group(kind):
    # 'plist' is a mixed label in the index, so it stays in "other".
    base = kind.split('.')[0]
    return 'email' if base == 'email' else KIND.get(kind) or KIND.get(base) or 'other'


def main():
    con = sqlite3.connect(f'file:{DB.as_posix()}?mode=ro', uri=True)
    sets, years, labels = {}, collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    for ds, kind, year, n, pages, red, marks, checked in con.execute(
            "select k.dataset, k.doc_type, substr(d.email_date, 1, 4), count(*), sum(k.total_pages), sum(k.has_redactions), sum(k.redaction_count), sum(coalesce(x.in_redaction_db, 0)) "
            'from document_classification k join documents d on d.efta_number = k.efta_number '
            'left join efta_crosswalk x on x.efta_number = k.efta_number group by 1, 2, 3'):
        g = group(kind)
        labels[g][kind] += n
        s = sets.setdefault(ds, {'documents': 0, 'pages': 0, 'checked': 0, 'redacted': 0, 'marks': 0, 'kinds': collections.defaultdict(lambda: [0, 0, 0])})
        s['documents'] += n; s['pages'] += pages or 0; s['checked'] += checked; s['redacted'] += red or 0; s['marks'] += marks or 0
        s['kinds'][g][0] += n; s['kinds'][g][1] += checked; s['kinds'][g][2] += red or 0
        if year and year.isdigit() and 1995 <= int(year) <= 2025:
            years[year][g] += n
    out = {'method': 'Counts from a third-party index of the DOJ release (rhowardstone/Epstein-research-data v6). Kinds were assigned by software and include '
                     'mistakes. Copies of the same document count separately. Redactions were found by the same index, by looking for blacked-out boxes; '
                     'files it did not check are marked as not measured.',
           'groups': GROUPS, 'documents': sum(s['documents'] for s in sets.values()), 'dated': sum(sum(c.values()) for c in years.values()),
           'years': {y: dict(c) for y, c in sorted(years.items())}, 'sets': {str(k): v for k, v in sorted(sets.items())}}
    (ROOT / 'data' / 'archive.json').write_text(json.dumps(out, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    print(out['documents'], out['dated']); print({k: v.most_common(6) for k, v in labels.items()})


if __name__ == '__main__':
    main()
