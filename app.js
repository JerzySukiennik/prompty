'use strict';
const byId=id=>document.getElementById(id);
const tidy=v=>v.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ł/g,'l');
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const date=new Intl.DateTimeFormat('pl',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const keyPattern=/^[A-Za-z0-9_-]{43}$/;
const fragment=new URLSearchParams(location.hash.slice(1));
let entries=[],selected='',active=null;
const search=byId('search'),source=byId('source'),copy=byId('copy'),err=byId('error');
function render(move=false){
  const words=tidy(search.value.trim()).split(/\s+/).filter(Boolean);
  const hits=entries.filter(e=>(!source.value||source.value===e.source)&&words.every(w=>e.index.includes(w)));
  if(!hits.some(e=>e.id===selected))selected=hits[0]?.id||'';
  const list=byId('results');
  list.replaceChildren(...hits.map(e=>{
    const li=document.createElement('li'),b=document.createElement('button');
    b.className='row';b.type='button';b.dataset.entry=e.id;b.setAttribute('aria-current',String(e.id===selected));
    const label=document.createElement('strong'),sub=document.createElement('small');
    label.textContent=e.title+(e.version?' · '+e.version:'');sub.textContent=e.summary;
    b.append(label,sub);li.append(b);return li;
  }));
  active=hits.find(e=>e.id===selected)||null;
  byId('count').textContent=hits.length+' z '+entries.length+' wpisów';
  byId('empty').hidden=!!active;byId('entry').hidden=!active;
  byId('copy-status').textContent='';copy.querySelector('span').textContent='Kopiuj prompt';
  if(!active)return;
  byId('meta').textContent=[date.format(new Date(active.date+'T00:00:00Z')),active.source,active.target,active.version].filter(Boolean).join(' · ');
  byId('title').textContent=active.title;byId('summary').textContent=active.summary;
  byId('paper').textContent=active.body;
  const origin=byId('origin');
  origin.hidden=!/^https:\/\/chatgpt\.com\//.test(active.sourceUrl||'');
  if(!origin.hidden)origin.href=active.sourceUrl;else origin.removeAttribute('href');
  if(move&&matchMedia('(max-width:670px)').matches)byId('title').focus();
}
byId('results').addEventListener('click',ev=>{
  const b=ev.target.closest('button[data-entry]');if(!b)return;
  selected=b.dataset.entry;
  [...byId('results').querySelectorAll('button')].forEach(n=>n.setAttribute('aria-current',String(n===b)));
  render(true);
  if(!matchMedia('(max-width:670px)').matches)byId('results').querySelector('[aria-current=true]')?.focus({preventScroll:true});
});
search.addEventListener('input',()=>render());
source.addEventListener('change',()=>render());
document.addEventListener('keydown',e=>{if(e.key==='/'&&!byId('shelf').hidden&&!['INPUT','TEXTAREA'].includes(e.target?.tagName)&&!e.metaKey&&!e.ctrlKey){e.preventDefault();search.focus()}});
byId('gate').addEventListener('submit',e=>{e.preventDefault();unlock(byId('key').value.trim())});
async function unlock(k){
  if(!keyPattern.test(k)){err.textContent='Wklej cały klucz dostępu.';err.hidden=false;return}
  const submit=byId('gate').querySelector('button');submit.disabled=true;err.hidden=true;
  try{
    if(!crypto.subtle)throw new Error('insecure');
    const res=await fetch('./archive.json',{cache:'no-store'});if(!res.ok)throw new Error('network');
    const data=await res.json();if(data.v!==1)throw new Error('network');
    const key=await crypto.subtle.importKey('raw',bytes(k),'AES-GCM',false,['decrypt']);
    const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(data.iv)},key,bytes(data.data));
    const parsed=JSON.parse(new TextDecoder().decode(plaintext));
    entries=parsed.entries.map(e=>({...e,index:tidy([e.title,e.summary,e.body,e.source,e.category].join(' '))}));
    source.replaceChildren(new Option('Wszystkie źródła',''),...[...new Set(entries.map(e=>e.source))].map(s=>new Option(s,s)));
    try{sessionStorage.setItem('prompty-key',k)}catch{}
    byId('key').value='';byId('gate').hidden=true;byId('shelf').hidden=false;byId('lock').hidden=false;render();
  }catch(e){err.textContent=e.message==='insecure'?'Otwórz bibliotekę przez HTTPS.':(e.name==='OperationError'?'Ten klucz nie pasuje do archiwum.':'Nie można wczytać archiwum. Spróbuj ponownie.');err.hidden=false;}
  finally{submit.disabled=false}
}
copy.addEventListener('click',async()=>{
  if(!active)return;const s=active.body;
  try{
    await navigator.clipboard.writeText(s);copy.querySelector('span').textContent='Skopiowano';byId('copy-status').textContent='Skopiowano cały prompt.';
  }catch{
    const range=document.createRange();range.selectNodeContents(byId('paper'));const sel=getSelection();sel.removeAllRanges();sel.addRange(range);
    byId('copy-status').textContent='Tekst zaznaczony. Możesz go teraz skopiować.';
  }
});
byId('download').addEventListener('click',()=>{
  if(!active)return;const url=URL.createObjectURL(new Blob([active.body],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=active.id+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
});
byId('lock').addEventListener('click',()=>{
  try{sessionStorage.removeItem('prompty-key')}catch{}
  entries=[];active=null;selected='';search.value='';source.replaceChildren();byId('results').replaceChildren();['meta','title','summary','paper','count','copy-status'].forEach(id=>byId(id).textContent='');
  byId('origin').removeAttribute('href');byId('shelf').hidden=true;byId('gate').hidden=false;byId('lock').hidden=true;byId('key').focus();
});
const fromUrl=fragment.get('k');if(fromUrl)history.replaceState(null,'',location.pathname+location.search);
let remembered='';try{remembered=sessionStorage.getItem('prompty-key')||''}catch{}
if(fromUrl||remembered)unlock(fromUrl||remembered);
