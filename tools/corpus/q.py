#!/usr/bin/env python3
"""Read-only helper for the corpus. Usage:
  q.py schema <db>
  q.py sql <db> "<sql>" [maxcol]
  q.py doc <efta_number> [maxchars]      full text of one document, page by page
  q.py fts "<fts5 query>" [limit]        search page text
db is one of: corpus, email, class, search, depo, hand
"""
import os
import sqlite3, sys
B=os.environ.get('OWL_CORPUS','corpus').rstrip('/')+'/'
DB={'corpus':B+'full_text_corpus.db','email':B+'meta/email_metadata.db','class':B+'meta/page_classifications.db','search':B+'meta/search_index.db','depo':B+'meta/deposition_transcripts.db','hand':B+'meta/handwriting_transcriptions.db'}
def con(n): return sqlite3.connect('file:'+DB[n]+'?mode=ro',uri=True)
a=sys.argv[1:]
if a[0]=='schema':
    c=con(a[1])
    for n,s in c.execute("select name,sql from sqlite_master where type in('table','view')"):
        try: k=c.execute(f'select max(rowid) from "{n}"').fetchone()[0]
        except Exception as e: k='?'
        print(f'-- {n} (~{k})\n{s}\n')
elif a[0]=='sql':
    c=con(a[1]); m=int(a[3]) if len(a)>3 else 300
    cur=c.execute(a[2]); print(' | '.join(d[0] for d in cur.description))
    for r in cur: print(' | '.join(str(x).replace('\n',' ⏎ ')[:m] for x in r))
elif a[0]=='doc':
    c=con('corpus'); m=int(a[2]) if len(a)>2 else 20000; out=0
    for p,t in c.execute('select page_number,text_content from pages where efta_number=? order by page_number',(a[1],)):
        print(f'--- {a[1]} page {p} ---'); print((t or '')[:max(0,m-out)]); out+=len(t or '')
        if out>=m: print('[truncated]'); break
elif a[0]=='fts':
    c=con('corpus'); lim=int(a[2]) if len(a)>2 else 20
    for r in c.execute("select p.efta_number,p.page_number,snippet(pages_fts,-1,'[',']',' … ',40) from pages_fts join pages p on p.rowid=pages_fts.rowid where pages_fts match ? limit ?",(a[1],lim)):
        print(r[0],'p',r[1],'|',r[2].replace('\n',' '))
