'use strict';
const Catalog=(()=>{
 const providers=new Map();
 function register(id,label,convert,credit=''){
  if(!/^[a-z]+$/.test(id)||providers.has(id))throw Error('Invalid provider');
  providers.set(id,{label,convert,credit});
 }
 const clean=(s,max=120)=>{
  if(typeof s!=='string'||!s.trim()||s.length>max)throw Error('Missing or invalid text field');
  return s.trim();
 };
 function address(ecu,cmd){
  if(typeof ecu!=='string'||!(/^[0-7][0-9A-F]{2}$|^[01][0-9A-F]{7}$/.test(ecu))||
     typeof cmd!=='string'||!(/^(01[0-9A-F]{2}|22[0-9A-F]{4})$/.test(cmd))||cmd.startsWith('22F1'))throw Error('Unsupported address or command');
 }
 function normalize(row){
  const {ecu,cmd,id,name,unit='raw',bit=0,bits,mul=1,div=1,add=0}=row;
  address(ecu,cmd);
  if(!Number.isInteger(bit)||bit<0||bit>32767||!Number.isInteger(bits)||bits<1||bits>32||
     ![mul,div,add].every(Number.isFinite)||div===0)throw Error('Unsupported bit range or scaling');
  const extra={};
  if(row.signed!==undefined){
   if(typeof row.signed!=='boolean')throw Error('Invalid signed flag');
   extra.signed=row.signed;
  }
  if(row.labels!==undefined){
   const labels=row.labels;
   if(!labels||typeof labels!=='object'||Array.isArray(labels)||!Object.keys(labels).length||
      extra.signed||mul!==1||div!==1||add!==0)throw Error('Invalid enum');
   extra.labels={};
   for(const [key,label] of Object.entries(labels)){
    if(!/^(0|[1-9][0-9]*)$/.test(key)||Number(key)>=2**bits)throw Error('Invalid enum key');
    extra.labels[key]=clean(label);
   }
  }
  return {...extra,ecu,cmd,id:clean(id),name:clean(name),unit:clean(unit,50),bit,bits,mul,div,add};
 }
 function decode(rule,data){
  if(!Array.isArray(data)||data.length*8<rule.bit+rule.bits||
     !data.every(x=>Number.isInteger(x)&&x>=0&&x<256))return null;
  let value=0;
  for(let i=rule.bit;i<rule.bit+rule.bits;i++)value=value*2+((data[i>>3]>>(7-i%8))&1);
  if(rule.labels)return rule.labels[value]??null;
  if(rule.signed&&value>=2**(rule.bits-1))value-=2**rule.bits;
  value=value*rule.mul/rule.div+rule.add;
  return Number.isFinite(value)?value:null;
 }
 function definitions(doc){
  if(!Array.isArray(doc.definitions)||doc.version!==1)throw Error('Expected version 1 definitions');
  for(const rule of doc.definitions){
   if(Object.keys(rule).some(k=>!['id','name','ecu','cmd','unit','bit','bits','mul','div','add'].includes(k)))throw Error('Unknown rule field');
  }
  return {rules:doc.definitions};
 }
 register('manual','Manufacturer documentation · transcribed JSON',definitions);
 register('internal','In-house definitions · JSON',definitions);
 register('capture','Scanner recording · JSON',doc=>{
  if(!['simulation','web-serial'].includes(doc.source)||!Array.isArray(doc.events)||!Array.isArray(doc.samples))throw Error('Expected a UniversalAutoCheck scan export');
  const observations=[];
  let skipped=0;
  for(const e of [...doc.events,...doc.samples]){
   if(!Array.isArray(e.rows)||!Array.isArray(e.errors)||e.errors.length){skipped++;continue}
   for(const r of e.rows){
    try{address(r.ecu,e.cmd)}catch{skipped++;continue}
    if(!['raw','decoded'].includes(r.kind)||!Array.isArray(r.data)||!r.data.length||r.data.length>64||
       !r.data.every(x=>Number.isInteger(x)&&x>=0&&x<=255)){skipped++;continue}
    observations.push({ecu:r.ecu,cmd:e.cmd,data:r.data,cycle:Number.isInteger(e.cycle)?e.cycle:0});
   }
  }
  return {observations,source:doc.source,skipped};
 });
 function prepare(provider,doc,vehicle,reference){
  const adapter=providers.get(provider);
  if(!adapter)throw Error('Provider unavailable');
  const result=adapter.convert(doc);
  let skipped=result.skipped||0;
  const rules=[],seen=new Set();
  for(const item of result.rules||[]){
   let rule;
   try{rule=normalize(item)}catch(err){if(!result.partial)throw err;skipped++;continue}
   const key=[rule.ecu,rule.cmd,rule.id].join('/');
   if(seen.has(key))throw Error('Duplicate definition: '+key);
   if(item.description?.trim())rule.description=clean(item.description,1200);
   if(item.note)rule.note=clean(item.note,500);
   seen.add(key);rules.push(rule);
  }
  let checked=false;
  if(provider==='internal'&&doc.tests!==undefined){
   if(!Array.isArray(doc.tests)||!rules.length)throw Error('Expected test vectors');
   const passed=new Set();
   for(const t of doc.tests){
    const rule=rules.find(r=>r.id===t.id&&r.ecu===t.ecu&&r.cmd===t.cmd);
    const value=rule?decode(rule,t.data):null;
    if(value===null||!Number.isFinite(t.expected)||Math.abs(value-t.expected)>1e-8)throw Error('Failed test vector');
    passed.add(rule);
   }
   if(passed.size!==rules.length)throw Error('Provide a test for every definition');
   checked=true;
  }
  const observations=result.observations||[];
  if(!rules.length&&!observations.length)throw Error('No supported measurements or definitions. Skipped '+skipped);
  return {provider,vehicle:clean(vehicle),reference:clean(reference,400),credit:adapter.credit,
   imported:new Date().toISOString(),confidence:result.source||(checked?'Fixture checked':'Unverified'),rules,observations,skipped};
 }
 function compare(pack,packs){
  const byKey=new Map();
  for(const p of packs)if(p.vehicle===pack.vehicle)for(const o of p.observations){
   const k=o.ecu+'/'+o.cmd;
   if(!byKey.has(k))byKey.set(k,[]);
   byKey.get(k).push({o,p});
  }
  return pack.rules.map(rule=>{
   const matches=byKey.get(rule.ecu+'/'+rule.cmd)||[];
   return {rule,count:matches.length,matches:matches.slice(0,50).map(({o,p})=>({value:decode(rule,o.data),source:p.confidence,reference:p.reference,cycle:o.cycle}))};
  });
 }
 return {providers,register,prepare,decode,compare};
})();
if(typeof module!=='undefined')module.exports=Catalog;
