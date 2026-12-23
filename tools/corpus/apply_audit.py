import os
import json
d=json.load(open(os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'verified.json'))
fl=[]
for g in range(4): fl+=json.load(open(os.environ.get('OWL_READS','reads').rstrip('/')+f'/audit/{g}.json'))
drop=set(); n=0
for f in fl:
    p=d.get(f['pack']);  i=f['item']
    if p is None: continue
    if f['fix']=='drop':
        if i in ('overview','caveats'): drop.add((f['pack'],'*'))
        else: drop.add((f['pack'],int(i)))
        continue
    fld=f['fix']['field']; new=f['fix']['new']
    if i in ('overview','caveats'): p[fld if fld in('overview','caveats') else i]=new
    else: p['items'][int(i)][fld]=new
    n+=1
for k in list(d):
    if (k,'*') in drop: del d[k]; continue
    d[k]['items']=[it for j,it in enumerate(d[k]['items']) if (k,j) not in drop]
json.dump(d,open(os.environ.get('OWL_READS','reads').rstrip('/')+'/'+'findings.json','w'),indent=1,ensure_ascii=False)
print('edits',n,'drops',len(drop),'packs',len(d),'items',sum(len(v['items']) for v in d.values()))
