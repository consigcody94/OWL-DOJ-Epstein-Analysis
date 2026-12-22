import os
import sqlite3,re,json,collections,random,sys
random.seed(7)
B=os.environ.get('OWL_CORPUS','corpus').rstrip('/')+'/'
ce=sqlite3.connect('file:'+B+'meta/email_metadata.db?mode=ro',uri=True)
cc=sqlite3.connect('file:'+B+'full_text_corpus.db?mode=ro',uri=True)
OUT=os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'packs/'
CAP=46000; DOC=3200
# id: (label, direct regex or None, fts phrases for mentions)
P={
'musk':('Elon Musk',r'\belon musk',['"elon musk"']),
'gates':('Bill Gates',r'\bbill gates',['"bill gates"']),
'barak':('Ehud Barak',r'ehud barak|ehbarak',['"ehud barak"']),
'ambani':('Anil Ambani',r'anil.?ambani',['"anil ambani"']),
'branson':('Richard Branson',r'richard branson',['"richard branson"']),
'clinton':('Bill Clinton',None,['"bill clinton"','"president clinton"']),
'trump':('Donald Trump',None,['"donald trump"']),
'modi':('Narendra Modi',None,['"narendra modi"','"prime minister modi"']),
'jagland':('Thorbjørn Jagland',r'jagland',['jagland']),
'mette_marit':('Mette-Marit, Crown Princess of Norway',None,['"mette marit"','"crown princess"']),
'lajcak':('Miroslav Lajčák',r'lajcak',['lajcak']),
'lutnick':('Howard Lutnick',r'howard lutnick|lutnick, howard',['lutnick']),
'mandelson':('Peter Mandelson',r'mandelson',['mandelson']),
'mitchell':('George J. Mitchell',None,['"george mitchell"','"senator mitchell"']),
'wasserman':('Casey Wasserman',r'casey wasserman',['"casey wasserman"']),
'rothschild':('Ariane de Rothschild',r'ariane de rothschild|a\. de rothschild',['"ariane de rothschild"']),
'kamen':('Dean Kamen',r'dean kamen',['"dean kamen"']),
'sinofsky':('Steven Sinofsky',r'sinofsky',['sinofsky']),
'tisch':('Steve Tisch',r'steven? tisch',['"steve tisch"']),
'ariely':('Dan Ariely',r'dan ariely',['"dan ariely"']),
'wexner':('Les Wexner',None,['wexner']),
'acosta':('R. Alexander Acosta',r'acosta',['acosta']),
'dershowitz':('Alan Dershowitz',r'alan dershowitz',['dershowitz']),
'andrew':('Prince Andrew',r'duke of york',['"prince andrew"','"duke of york"']),
'richardson':('Bill Richardson',r'bill richardson',['"bill richardson"','"governor richardson"']),
'kellen':('Sarah Kellen',r'sarah kellen',['"sarah kellen"']),
'groff':('Lesley Groff',r'lesley groff',['"lesley groff"']),
'marcinkova':('Nadia Marcinkova',None,['marcinkova','"nadia marcinko"']),
'brunel':('Jean-Luc Brunel',r'jean.?luc brunel',['brunel']),
'lefkowitz':('Jay Lefkowitz',r'lefkowitz',['lefkowitz']),
'starr':('Ken Starr',r'ken(neth)? (w\. )?starr|starr, ken',['"ken starr"','"kenneth starr"']),
'rodgers':('David Rodgers',r'dav(id|e) rodgers',['"david rodgers"','"dave rodgers"']),
'visoski':('Larry Visoski',r'visoski',['visoski']),
'black':('Roy Black',r'roy black',['"roy black"']),
'strauss':('Audrey Strauss',r'audrey strauss',['"audrey strauss"']),
'shuliak':('Karyna Shuliak',r'shuliak',['shuliak']),
'dubin_eva':('Eva Andersson Dubin',r'eva dubin',['"eva dubin"']),
'kotick':('Bobby Kotick',r'kotick',['kotick']),
'attia':('Peter Attia',r'peter attia',['"peter attia"']),
'poole':('Christopher Poole',r'chris(topher)? poole',['"chris poole"','"christopher poole"']),
'maxwell':('Ghislaine Maxwell',r'ghislaine maxwell|\bg ?max\b|gmax',['"ghislaine maxwell"']),
# prominent correspondents not yet on the site
'x_ruemmler':('Kathryn Ruemmler',r'ruemmler',['ruemmler']),
'x_ito':('Joi Ito',r'\bjoi ito',['"joi ito"']),
'x_summers':('Larry Summers',r'(larry|lawrence)( h\.)? summers',['"larry summers"']),
'x_chomsky':('Noam Chomsky',r'noam chomsky',['"noam chomsky"']),
'x_staley':('Jes Staley',r'jes staley|staley, jes',['"jes staley"']),
'x_thiel':('Peter Thiel',r'peter thiel',['"peter thiel"']),
'x_bannon':('Steve Bannon',r'steve bannon',['"steve bannon"']),
'x_nikolic':('Boris Nikolic',r'nikolic',['nikolic']),
'x_wolff':('Michael Wolff',r'michael wolff',['"michael wolff"']),
'x_leonblack':('Leon Black',r'leon black',['"leon black"']),
'x_krauss':('Lawrence Krauss',r'lawrence krauss',['"lawrence krauss"']),
'x_sulayem':('Sultan Ahmed bin Sulayem',r'sulayem',['sulayem']),
'x_indyke':('Darren Indyke',r'indyke',['indyke']),
'x_kahn':('Richard Kahn',r'rich(ard)? kahn',['"richard kahn"']),
'x_villafana':('A. Marie Villafaña (line prosecutor, SDFL)',r'villafa',['villafana']),
'x_allen':('Woody Allen / Soon-Yi Previn',r'soon.?yi|woody allen',['"woody allen"']),
}
ONLY=set(sys.argv[1:])
rx={k:re.compile(v[1],re.I) for k,v in P.items() if v[1]}
cand=collections.defaultdict(list)
for efta,sc,fn,fe,to,subj,dt,eis in ce.execute("select efta_number,sender_canonical,from_name,from_email,to_json,subject,date_normalized,epstein_is_sender from emails where is_noise=0 and coalesce(is_promotional,0)=0 and message_index=0"):
    s=' '.join(x for x in (sc,fn,fe) if x); t=to or ''
    for k,r in rx.items():
        if ONLY and k not in ONLY: continue
        a=bool(r.search(s)); b=bool(r.search(t))
        if a or b: cand[k].append((efta,sc or fn or '',t[:160],subj or '',dt or '', 'from' if a else 'to', eis or 0))
def text(efta,maxc=DOC):
    out=[];n=0
    for p,t in cc.execute('select page_number,text_content from pages where efta_number=? order by page_number',(efta,)):
        t=t or ''; out.append(t); n+=len(t)
        if n>=maxc: break
    return '\n'.join(out)
NOISE=re.compile(r'unsubscribe|view (this|in) (email|browser)|newsletter|all rights reserved',re.I)
def pick_direct(k,want):
    rows=cand[k]; random.shuffle(rows)
    # per-year buckets, prefer 'from' the person and Epstein-as-sender to the person
    by=collections.defaultdict(list)
    for r in rows: by[(r[4] or '0000')[:4]].append(r)
    years=sorted(by); sel=[]; seen_subj=collections.Counter(); seen_txt=set(); tried=0
    idx={y:0 for y in years}
    for y in years: by[y].sort(key=lambda r:(0 if r[5]=='from' else (1 if r[6] else 2)))
    while len(sel)<want and tried<6000:
        prog=False
        for y in years:
            while idx[y]<len(by[y]):
                r=by[y][idx[y]]; idx[y]+=1; tried+=1
                sj=re.sub(r'^((re|fw|fwd):\s*)+','',r[3].lower()).strip()
                if seen_subj[sj]>=2 and sj: continue
                t=text(r[0])
                if len(t)<260 or NOISE.search(t) or (len(t)<800 and 'property of Jeffrey Epstein' in t): continue
                key=re.sub(r'\W+','',t[:300].lower())
                if key in seen_txt: continue
                seen_txt.add(key); seen_subj[sj]+=1; sel.append((r,t[:DOC])); prog=True; break
            if len(sel)>=want: break
        if not prog: break
    return sel
NONEMAIL=('fbi_302','fbi.302','fbi.302_continuation','fbi_report','fbi.report','fbi_ec','deposition','transcript.deposition','transcript','transcript.hearing','memo','court_filing','court.filing','letter','handwritten','legal_document','grand_jury','police_report','plea_agreement','subpoena','scan','misc','phone_record','calendar','financial','financial.kyc','travel_record','travel.flight_log','contact_info')
def pick_mentions(phrases,want,emails_from_epstein=0):
    sel=[];seen=set()
    q=' OR '.join(phrases)
    def run(sqlfilter,n,per_type):
        cnt=collections.Counter()
        sql="select p.efta_number,p.page_number,d.doc_type,snippet(pages_fts,2,'','','',64),p.text_content from pages_fts join pages p on p.id=pages_fts.rowid join document_classification d on d.efta_number=p.efta_number where pages_fts match ? and "+sqlfilter+" limit 3000"
        rows=cc.execute(sql,(q,)).fetchall(); random.shuffle(rows); got=0
        for efta,pg,dt,snip,t in rows:
            if got>=n: break
            if efta in seen or cnt[dt]>=per_type: continue
            t=t or ''
            if NOISE.search(t) or len(t)<200: continue
            core=snip.strip()[:40]; i=t.find(core) if core else -1
            if i<0:
                m=re.search('|'.join(re.escape(w) for ph in phrases for w in re.findall(r'[a-z]{5,}',ph.lower())),t,re.I); i=m.start() if m else 0
            a=max(0,i-1300); w=t[a:a+2800]
            seen.add(efta); cnt[dt]+=1; got+=1; sel.append((efta,pg,dt,w))
    run("d.doc_type in (%s)"%','.join("'%s'"%x for x in NONEMAIL),want,4)
    if emails_from_epstein:
        run("d.doc_type like 'email%' and p.efta_number in (select efta_number from documents where sender like '%Epstein%')",emails_from_epstein,99)
    return sel
meta={}
for k,(label,dre,phr) in P.items():
    if ONLY and k not in ONLY: continue
    nd=len(cand.get(k,[]))
    direct=pick_direct(k,24) if nd>=8 else (pick_direct(k,nd) if nd else [])
    ment=pick_mentions(phr, 8 if len(direct)>=18 else 14, emails_from_epstein=(0 if len(direct)>=18 else 12))
    parts=[f'# READING PACK: {label}  (pack id: {k})\nDirect emails found in index: {nd}. This pack holds {len(direct)} direct emails and {len(ment)} other documents that mention the name.\n']
    size=0;ids=[]
    for (r,t) in direct:
        blk=f'\n\n===== DOC {r[0]} | type: email | index says sender: {r[1]} | to: {r[2]} | subject: {r[3]} | date: {r[4]} | person is: {r[5]} =====\n{t}'
        if size+len(blk)>CAP*0.72: break
        parts.append(blk); size+=len(blk); ids.append(r[0])
    for (efta,pg,dt,w) in ment:
        blk=f'\n\n===== DOC {efta} | page {pg} | type: {dt} | excerpt around a mention (not the whole page) =====\n{w}'
        if size+len(blk)>CAP: break
        parts.append(blk); size+=len(blk); ids.append(efta)
    open(OUT+k+'.txt','w').write(''.join(parts)); meta[k]={'label':label,'direct_in_index':nd,'docs':ids,'chars':size}
    print(k,nd,len(ids),size,flush=True)
old={}
try: old=json.load(open(os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'packs_meta.json'))
except Exception: pass
old.update(meta); json.dump(old,open(os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'packs_meta.json','w'),indent=1)
