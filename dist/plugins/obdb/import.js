'use strict';
function installOBDb(registry){
 registry.register('obdb','OBDb · v3 signalset JSON',doc=>{
  if(!Array.isArray(doc.commands))throw Error('Expected a v3 commands array');
  const rules=[];
  let skipped=0;
  for(const c of doc.commands){
   if(!Array.isArray(c.signals))throw Error('Missing signals array');
   const requests=Object.entries(c.cmd||{});
   const [service,pid]=requests[0]||[];
   if(requests.length!==1||typeof pid!=='string'||!['01','22'].includes(service)||
      c.eax!=null||c.filter!=null||c.dbg||!c.rax||c.fcm1!=null||
      !/^[0-7][0-9A-F]{2}$/.test(c.hdr)||!/^7[0-9A-F]{2}$/.test(c.rax)){
    skipped+=c.signals.length;continue;
   }
   for(const s of c.signals){
    const f=s.fmt;
    if(!f||Object.keys(f).some(k=>!['bix','len','mul','div','add','unit','min','max','map','sign'].includes(k))){
     skipped++;continue;
    }
    if(f.map!==undefined&&(!f.map||typeof f.map!=='object'||Array.isArray(f.map))){skipped++;continue}
    const labels=f.map?Object.fromEntries(Object.entries(f.map).map(([k,v])=>[k,v?.description||v?.value])):undefined;
    rules.push({description:typeof s.description==='string'?s.description.slice(0,1200):undefined,signed:f.sign,labels,note:'Request '+c.hdr+(c.dbgfilter?' · debug filter '+JSON.stringify(c.dbgfilter):''),ecu:c.rax,cmd:service+pid,id:s.id,name:s.name,unit:f.unit,bit:f.bix,bits:f.len,mul:f.mul,div:f.div,add:f.add});
   }
  }
  return {rules,partial:true,skipped};
 },'OBDb contributors · https://github.com/OBDb · CC BY-SA 4.0 · converted subset');
}
if(typeof module!=='undefined')module.exports=installOBDb;
else installOBDb(Catalog);
