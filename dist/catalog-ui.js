'use strict';
const get=id=>document.getElementById(id);
const storeKey='uac.catalog.v1';
const message=text=>get('status').textContent=text;
function node(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
let pending,revision=0;
function invalidate(){
 revision++;pending=null;get('save').disabled=true;message('');
 get('hint').textContent=Catalog.providers.get(get('provider').value)?.credit||'Use only authorised sources. Files stay in this browser.';
}
function read(){return JSON.parse(localStorage.getItem(storeKey)||'[]')}
function valueText(value,rule){
 if(value===null)return 'Unknown value or unsupported payload';
 return typeof value==='string'?value:Number(value.toFixed(5))+' '+rule.unit;
}
function draw(){
 const packs=read(),q=get('search').value.trim().toLowerCase();
 get('profiles').replaceChildren(...[...new Set(packs.map(p=>p.vehicle))].map(x=>node('option',x)));
 const root=get('packs');root.replaceChildren();
 for(const pack of packs){
  if(!JSON.stringify(pack).toLowerCase().includes(q))continue;
  const card=node('article',''),head=node('div',''),remove=node('button','Remove');
  head.className='row';head.append(node('strong',pack.vehicle+' · '+pack.provider),remove);
  remove.onclick=()=>{
   if(!confirm('Remove this saved import?'))return;
   try{localStorage.setItem(storeKey,JSON.stringify(read().filter(p=>p.key!==pack.key)));draw()}catch(e){message(e.message)}
  };
  card.append(head,node('small',pack.confidence+' · '+pack.imported.slice(0,10)+' · '+pack.skipped+' skipped'),
   node('p',pack.reference+' '+pack.credit));
  if(pack.observations.length)card.append(node('b',pack.observations.length+' captured readings · see matching definitions for values'));
  for(const {rule,matches,count} of Catalog.compare(pack,packs)){
   if(q&&!JSON.stringify([pack.vehicle,pack.provider,pack.reference,rule]).toLowerCase().includes(q))continue;
   const item=node('details','');
   item.append(node('summary',rule.ecu+' / '+rule.cmd+' · '+rule.name+' · '+(matches.length?count+' matches':'No matching recording')),
    node('p',rule.id+' · bit '+rule.bit+', '+rule.bits+' bits · '+(rule.labels?'Lookup table':(rule.signed?'signed':'unsigned')+' raw × '+rule.mul+' / '+rule.div+' + '+rule.add+' '+rule.unit)+' '+(rule.note||'')));
   for(const m of matches.slice(0,50))item.append(node('div',m.source+' · '+m.reference+' · sweep '+m.cycle+' · '+(valueText(m.value,rule))));
   if(count>50)item.append(node('small','Showing first 50 matches'));
   const input=node('input',''),answer=node('output','');
   input.placeholder='Payload bytes only, e.g. 1A F8';input.maxLength=512;
   input.setAttribute('aria-label','Hex payload for '+rule.id);
   input.oninput=()=>{
    const hex=input.value.replace(/\s/g,'');
    const value=/^(?:[0-9a-f]{2})+$/i.test(hex)?Catalog.decode(rule,hex.match(/../g).map(s=>parseInt(s,16))):null;
    answer.textContent=!hex?'':valueText(value,rule);
   };
   item.append(input,answer);
   card.append(item);
  }
  root.append(card);
 }
 if(!root.childNodes.length)root.append(node('p',q?'No matching imports.':'No saved imports yet.'));
}
async function init(){
 try{
  const names=await (await fetch('/api/importers')).json();
  for(const name of names)if(/^[a-z]+$/.test(name)){
   try{await import('./plugins/'+name+'/import.js')}catch{message('Could not load '+name)}
  }
 }catch{/* Built-in providers remain usable without a manifest. */}
 for(const [id,p] of Catalog.providers){
  const option=node('option',p.label);option.value=id;get('provider').append(option);
 }
 for(const id of ['provider','vehicle','ref','file'])get(id).oninput=invalidate;
 get('search').oninput=draw;
 get('preview').onclick=async()=>{
  invalidate();const start=revision;
  try{
   const file=get('file').files[0];
   if(!file||file.size>4000000)throw Error('Choose a JSON file up to 4 MB');
   const doc=JSON.parse(await file.text());
   if(start!==revision)return;
   pending=Catalog.prepare(get('provider').value,doc,get('vehicle').value,get('ref').value);
   message(pending.rules.length+' definitions · '+pending.observations.length+' observations · '+pending.skipped+' skipped · '+pending.confidence);
   get('save').disabled=false;
  }catch(e){message(e.message)}
 };
 get('save').onclick=()=>{
  if(!pending)return;
  try{
   const packs=read();
   if(packs.some(p=>p.vehicle===pending.vehicle&&p.reference===pending.reference&&p.provider===pending.provider))throw Error('Already imported. Remove the old batch or use a distinct revision.');
   localStorage.setItem(storeKey,JSON.stringify([...packs,{...pending,key:crypto.randomUUID()}]));
   invalidate();draw();message('Saved locally.');
  }catch(e){message(e.message)}
 };
 invalidate();draw();
 get('example').textContent=await (await fetch('./example-rpm.json')).text();
}
init().catch(e=>message(e.message));
