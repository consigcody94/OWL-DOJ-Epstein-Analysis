const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const pics=[
 ['hall-0.jpg','A','The third-floor hall','The model depicts the hall and the placement of framed works. Abstract panels replace sensitive images.','Reconstructed paneled hall with a framed waterfront, blue runner and light vestibule','https://epstein-data.com/pdf/EFTA01302380.pdf#page=3'],
 ['hall-1.jpg','B','Before the doorway','The dark display faces the framed waterfront in this reconstruction. Their positions are approximate.','Reconstruction facing the lighter doorway and the two displays','https://epstein-data.com/pdf/EFTA01302380.pdf#page=3'],
 ['hall-5.jpg','F','The white passage','The model places the blue runner along the passage. The connection to the paneled hall is an estimate.','Reconstructed white passage with a narrow blue runner','https://epstein-data.com/pdf/EFTA01302380.pdf#page=7'],
 ['island.jpg','','Little Saint James','The model combines 2018 elevation data with aerial views from several dates. It depicts no single date with certainty.','Model of Little Saint James, including interpreted rooflines and the coastline','https://media-cdn.rollcall.com/epstein-files/EFTA00019669.pdf#page=6']
]
const hash=['manhattan','doorway','passage','little-saint-james']
let i=0,fr
function pop(id){$(id).showModal();$(id).scrollTop=0}
for(const b of all('dialog .close'))b.onclick=()=>b.closest('dialog').close()
$('.guide').onclick=()=>pop('#method')
$('#planBtn').onclick=()=>pop('#records')
function menu(open){$('.drawer').setAttribute('aria-expanded',String(open));$('#nav').classList.toggle('open',open)}
$('.drawer').onclick=()=>menu(!$('#nav').classList.contains('open'))
$('#nav').onclick=()=>menu(false)
function show(n,update=true){
 i=n;const [url,stop,title,desc,alt,source]=pics[n]
 if(update) history.replaceState(null,'','#'+hash[i])
 all('#list button').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===Number(n===3))))
 $('#still').src=url;$('#still').alt=alt;$('#still').classList.toggle('terrain',n===3)
 $('#name').textContent=title;$('#desc').textContent=desc;$('#id').textContent=n===3?'2018–19':'JUL 2019'
 $('#page').textContent=n===3?'ISLAND MODEL':'HALL MODEL   /   0'+(n+1)+' OF 03'
 $('#source').href=source;$('.pager').hidden=n===3
}
const byLink=()=>show(Math.max(0,hash.indexOf(location.hash.slice(1))),false)
byLink();addEventListener('hashchange',byLink)
all('#list button').forEach((b,j)=>b.onclick=()=>show(j===1?3:0))
all('.pager button').forEach((b,j)=>b.onclick=()=>show((i+(j?1:2))%3))
$('#full').onclick=()=>{$('#large').src=$('#still').src;$('#large').alt=$('#still').alt;$('#zTitle').textContent=pics[i][2]+' · Reconstruction';pop('#zoom')}
const terms=['manhattan townhouse new york third floor hallway wall passage runner frame nyc july 2019 71st efta00000213 efta00000214 efta00001095 efta00000202 efta00000774 efta01302380','little saint james st usvi u s virgin islands lsj terrain beach dock roofs 2018 2019 efta00019669 efta00019674 efta00019675 efta00019676 efta00019677 efta00019678 efta00019679']
$('#q').oninput=()=>{
 const q=$('#q').value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
 let v=[]
 all('#list button').forEach((b,j)=>{b.hidden=!q.split(' ').every(s=>terms[j].includes(s));if(!b.hidden)v.push(j)})
 $('#count').textContent='0'+v.length;$('#location').hidden=!v.length;$('#nores').hidden=!!v.length
 if(v.length===1)show(v[0]===1?3:/doorway|214$/.test(q)?1:/passage|202$/.test(q)?2:0)
}
$('#clear').onclick=()=>{$('#q').value='';$('#q').oninput();$('#q').focus()}
function launch(){
 if(fr)return
 fr=document.createElement('iframe');fr.title=pics[i][2]+' · Historical reconstruction'
 fr.src=i===3?'little-saint-james/':'hallway/#'+pics[i][1]
 $('.viewerHead span').textContent=i===3?'Little Saint James  /  2018–19':'Manhattan  /  July 2019'
 $('#viewer').append(fr);$('#viewer').hidden=false;document.body.classList.add('viewing');$('#back').focus()
 fr.onload=()=>{if(fr)fr.contentWindow.addEventListener('keydown',e=>{if(e.key==='Escape'&&!fr?.contentDocument.querySelector('dialog[open]'))exitModel()})}
}
function exitModel(){if(!fr)return;$('#viewer').hidden=true;fr.remove();fr=null;document.body.classList.remove('viewing');$('#open').focus()}
$('#open').onclick=launch;$('#back').onclick=exitModel
document.addEventListener('keydown',e=>{
 if($('dialog[open]')||e.target.matches('input'))return
 if(e.key==='Escape'){if(fr)exitModel();menu(false);return}
 if(!fr&&i<3&&['ArrowLeft','ArrowRight'].includes(e.key))show((i+(e.key==='ArrowRight'?1:2))%3)
})
