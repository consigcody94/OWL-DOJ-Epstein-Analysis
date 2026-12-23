"""Check every reader item against the corpus. Keep only items whose quote is found verbatim
(whitespace-insensitive) in the cited document, and that pass privacy filters."""
import os
import sqlite3,re,json,glob,os,collections
B=os.environ.get('OWL_CORPUS','corpus').rstrip('/')+'/'
cc=sqlite3.connect('file:'+B+'full_text_corpus.db?mode=ro',uri=True)
meta=json.load(open(os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'packs_meta.json'))
def norm(s): return re.sub(r'\s+',' ',(s or '')).strip().lower()
def loose(s): return re.sub(r'[^a-z0-9]+','',(s or '').lower())
ch=sqlite3.connect('file:'+B+'meta/handwriting_transcriptions.db?mode=ro',uri=True)
cache={}
def doc(e):
    if e not in cache:
        t='\n'.join((t or '') for (t,) in cc.execute('select text_content from pages where efta_number=? order by page_number',(e,)))
        t+='\n'+'\n'.join((x or '') for (x,) in ch.execute('select transcript from transcriptions where efta_number=?',(e,)))
        cache[e]=t
    return cache[e]
PII=re.compile(r'[\w.+-]+@[\w-]+\.\w+|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b|\b\d{10,}\b')
def link(e):
    r=cc.execute('select dataset,pdf_url from documents where efta_number=?',(e,)).fetchone()
    if not r: return None
    if r[1]: return r[1]
    if r[0] and 1<=r[0]<=12 and e.startswith('EFTA'): return f'https://www.justice.gov/epstein/files/DataSet%20{r[0]}/{e}.pdf'
    return None
res={}; stats=collections.Counter(); bad=[]
for f in sorted(glob.glob(os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'out/*.json')):
    k=os.path.basename(f)[:-5]
    try: d=json.load(open(f))
    except Exception as ex: bad.append((k,'json',str(ex)[:80])); continue
    keep=[]
    for it in d.get('items',[]):
        stats['items']+=1
        e=(it.get('doc') or '').strip(); q=it.get('quote') or ''
        if e not in meta.get(k,{}).get('docs',[]): bad.append((k,e,'doc not in pack')); stats['notinpack']+=1; continue
        t=doc(e)
        exact=norm(q) in norm(t)
        if not exact and not (len(loose(q))>=30 and loose(q) in loose(t)): bad.append((k,e,'quote mismatch: '+q[:70])); stats['mismatch']+=1; continue
        if PII.search(q) or PII.search(it.get('summary','')): bad.append((k,e,'contact detail')); stats['pii']+=1; continue
        if not (25<=len(q)<=260): bad.append((k,e,'quote length %d'%len(q))); stats['length']+=1; continue
        it['quote']=re.sub(r'\s+',' ',q).strip(); it['doc']=e; it['url']=link(e); it['exact']=exact
        keep.append(it); stats['kept']+=1
    d['items']=keep; d['docs_in_pack']=len(meta.get(k,{}).get('docs',[])); res[k]=d
json.dump(res,open(os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'verified.json','w'),indent=1,ensure_ascii=False)
print(dict(stats)); print('packs',len(res))
for b in bad: print('  DROP',b)
