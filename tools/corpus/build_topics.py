import os
import sqlite3,re,json,collections,random
random.seed(11)
B=os.environ.get('OWL_CORPUS','corpus').rstrip('/')+'/'
cc=sqlite3.connect('file:'+B+'full_text_corpus.db?mode=ro',uri=True)
ch=sqlite3.connect('file:'+B+'meta/handwriting_transcriptions.db?mode=ro',uri=True)
OUT=os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'packs/'; CAP=46000
NOISE=re.compile(r'unsubscribe|view (this|in) (email|browser)|newsletter',re.I)
def doc_text(efta,maxc):
    out=[];n=0
    for p,t in cc.execute('select page_number,text_content from pages where efta_number=? order by page_number',(efta,)):
        t=t or ''; out.append(t); n+=len(t)
        if n>=maxc: break
    return '\n'.join(out)[:maxc]
def by_type(types,n,maxc,minpages=1):
    rows=cc.execute("select efta_number,doc_type,total_pages from document_classification where doc_type in (%s) and total_pages>=?"%','.join("'%s'"%t for t in types),(minpages,)).fetchall()
    random.shuffle(rows); out=[]
    for e,dt,tp in rows:
        t=doc_text(e,maxc)
        if len(t)<500: continue
        out.append((e,0,dt,f'{tp} pages; first {maxc} characters',t))
        if len(out)>=n: break
    return out
def by_fts(q,n,maxc,typefilter=None,per_type=5,extra=''):
    sql="select p.efta_number,p.page_number,d.doc_type,snippet(pages_fts,2,'','','',64),p.text_content from pages_fts join pages p on p.id=pages_fts.rowid join document_classification d on d.efta_number=p.efta_number where pages_fts match ? "+(("and d.doc_type in (%s) "%','.join("'%s'"%t for t in typefilter)) if typefilter else '')+extra+" limit 4000"
    rows=cc.execute(sql,(q,)).fetchall(); random.shuffle(rows); out=[];seen=set();cnt=collections.Counter();seentxt=set()
    for e,pg,dt,snip,t in rows:
        t=t or ''
        if e in seen or cnt[dt]>=per_type or len(t)<300 or NOISE.search(t): continue
        core=snip.strip()[:40]; i=t.find(core) if core else 0
        a=max(0,(i if i>0 else 0)-maxc//2); w=t[a:a+maxc]
        key=re.sub(r'\W+','',w[:200].lower())
        if key in seentxt: continue
        seentxt.add(key); seen.add(e); cnt[dt]+=1; out.append((e,pg,dt,'excerpt around a search hit (not the whole page)',w))
        if len(out)>=n: break
    return out
def hand(n,maxc):
    rows=ch.execute("select efta_number,page_number,document_type,subject_role,interview_date,transcript from transcriptions where length(transcript)>700").fetchall()
    random.shuffle(rows); out=[];seen=set()
    for e,pg,dt,role,d,t in rows:
        if e in seen: continue
        seen.add(e); out.append((e,pg,'handwritten ('+str(dt)+')',f'AI transcription of handwriting; subject role: {role}; date: {d}',t[:maxc]))
        if len(out)>=n: break
    return out
EM=('email','email.header','email.chain','email.body')
T={
't_fbi302_a':('FBI interview reports (FD-302), random sample A',lambda:by_type(['fbi_302','fbi.302'],14,3200)),
't_fbi302_b':('FBI interview reports (FD-302), random sample B',lambda:by_type(['fbi_302','fbi.302_continuation'],14,3200)),
't_fbi_ec':('FBI internal communications and reports, random sample',lambda:by_type(['fbi_ec','fbi_report','fbi.report'],15,3000)),
't_mcc':('Epstein\'s detention and death at MCC New York',lambda:by_fts('"suicide watch" OR "special housing unit" OR "psychological observation" OR "cellmate"',16,2900,per_type=6)),
't_npa':('The 2007-2008 non-prosecution agreement, as discussed in emails',lambda:by_fts('"non-prosecution agreement" OR "non prosecution agreement" OR "deferred prosecution"',16,2900,typefilter=EM,per_type=20)),
't_bank':('Bank compliance and risk reviews of Epstein accounts',lambda:by_fts('epstein AND ("suspicious activity" OR "reputational risk" OR "high risk client" OR "enhanced due diligence" OR "KYC")',16,2900,per_type=6)),
't_hand':('Handwritten notes (AI transcriptions), random sample',lambda:hand(16,2900)),
't_grandjury':('Grand jury material, random sample',lambda:by_type(['grand_jury'],14,3200)),
't_police':('Police reports, random sample',lambda:by_type(['police_report'],14,3200)),
't_depo':('Depositions, random sample',lambda:by_type(['deposition','transcript.deposition'],14,3200,minpages=4)),
't_trusts':('Trusts, companies and money movement',lambda:by_fts('"southern trust" OR "financial trust company" OR "butterfly trust" OR "southern financial"',16,2900,per_type=5)),
't_properties':('The island, the ranch and the houses: staff and operations',lambda:by_fts('"little st james" OR "little saint james" OR "zorro ranch" OR "great st james"',16,2900,per_type=4)),
't_press':('Press strategy and reputation management',lambda:by_fts('"miami herald" OR "julie brown" OR "daily beast" OR "vanity fair"',16,2900,typefilter=EM,per_type=20,extra="and p.efta_number in (select efta_number from documents where sender like '%Epstein%') ")),
't_custody2008':('The 2008-2009 Florida jail term and work release',lambda:by_fts('"work release" OR "stockade" OR "house arrest" OR "community control"',16,2900,per_type=5)),
't_prosecution2019':('The 2019 federal case: warrants, searches and charging',lambda:by_fts('"search warrant" AND epstein AND (2019 OR "9 East 71st")',16,2900,typefilter=['fbi_302','fbi_ec','fbi_report','memo','court_filing','legal_document','subpoena','scan','misc','indictment'],per_type=4)),
}
meta=json.load(open(os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'packs_meta.json'))
for k,(label,fn) in T.items():
    docs=fn(); parts=[f'# READING PACK: {label}  (pack id: {k})\n']; size=0; ids=[]
    for e,pg,dt,note,t in docs:
        blk=f'\n\n===== DOC {e} | page {pg} | type: {dt} | {note} =====\n{t}'
        if size+len(blk)>CAP: break
        parts.append(blk); size+=len(blk); ids.append(e)
    open(OUT+k+'.txt','w').write(''.join(parts)); meta[k]={'label':label,'docs':ids,'chars':size}; print(k,len(ids),size,flush=True)
json.dump(meta,open(os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'packs_meta.json','w'),indent=1)
