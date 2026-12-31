'use strict';
const Report=((labels,learn,obd)=>{
 function explain(code){
  if(typeof code!=='string'||!(/^(?:[PCBU][0-3][0-9A-F]{3}|(?:[0-9A-F]{2}){1,3})$/.test(code)))throw Error('Invalid diagnostic code');
  const fault=/^[PCBU][0-3][0-9A-F]{3}$/.test(code);
  const lesson=learn.lesson(code);
  return {code,title:fault?labels.value(code).slice(code.length+3):labels.title(code,obd.signal),
   explanation:lesson.text,components:lesson.parts.map(id=>({id,name:learn.parts[id][0],description:learn.parts[id][1]}))};
 }
 function summarize(events){
  const faults=[],issues=[],seen=new Set(),states={'03':'Stored','07':'Pending','0A':'Permanent'};
  for(const e of events){
   if(e.errors.length||!e.rows.length)issues.push({command:e.cmd,title:labels.title(e.cmd,obd.signal),errors:e.errors});
   if(!states[e.cmd])continue;
   for(const row of e.rows){
    if(row.kind!=='decoded')continue;
    for(const code of row.value.split(', ')){
     const key=[row.ecu,e.cmd,code].join('/');
     if(!/^[PCBU][0-3][0-9A-F]{3}$/.test(code)||seen.has(key))continue;
     seen.add(key);faults.push({...explain(code),ecu:row.ecu,status:states[e.cmd]});
    }
   }
  }
  const checked=Object.keys(states).filter(cmd=>events.some(e=>e.cmd===cmd&&e.rows.some(r=>r.kind==='decoded')));
  return {faults,issues,checked,requests:events.length};
 }
 return {summarize,explain};
})(...(typeof module!=='undefined'?[require('./labels.js'),require('./learn.js'),require('./obd.js')]:[Labels,Learn,OBD]));
if(typeof module!=='undefined')module.exports=Report;
