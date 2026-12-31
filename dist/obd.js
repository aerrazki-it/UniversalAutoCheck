'use strict';
const OBD=(()=>{
const hex=n=>n.toString(16).toUpperCase().padStart(2,'0'), raw=a=>a.map(hex).join(' ');
const codes={'03':'Stored codes','07':'Pending codes','0A':'Permanent codes'};
const modes={'19':'UDS fault status','22':'UDS data','01':'Current data','02':'Freeze frame 0','06':'Monitor tests','09':'Vehicle information',...codes};
function frames(text,lab=false){
 const out=[],pending=new Map(),errors=[];
 for(const line of text.toUpperCase().split(/[\r\n]+/)){
  const s=line.replace(/\s/g,'').replace(/^SEARCHING\.*|^BUSINIT:OK/,'');
  if(!s)continue;
  const match=s.match(/^(708|7E[89A-F]|18DAF1[0-9A-F]{2})((?:[0-9A-F]{2}){2,8})$/);
  if(!match||(match[1]==='708'&&lab!==true)){errors.push(line);continue}
  const [,ecu,data]=match,a=data.match(/../g).map(x=>parseInt(x,16)),pci=a.shift(),kind=pci>>4;
  if(kind!==2&&pending.delete(ecu))errors.push(ecu+' incomplete');
  if(kind===0&&pci>0&&pci<=a.length)out.push({ecu,bytes:a.slice(0,pci)});
  else if(kind===1&&a.length===7&&((pci&15)*256+a[0])>7)pending.set(ecu,{len:(pci&15)*256+a.shift(),seq:1,bytes:a});
  else if(kind===2&&pending.get(ecu)?.seq===(pci&15)){
   const p=pending.get(ecu);p.bytes.push(...a);p.seq=(p.seq+1)%16;
   if(p.bytes.length>=p.len){out.push({ecu,bytes:p.bytes.slice(0,p.len)});pending.delete(ecu)}
  }else{pending.delete(ecu);errors.push(ecu+' invalid frame')}
 }
 for(const ecu of pending.keys())errors.push(ecu+' incomplete');
 return {out,errors};
}
function setup(profile){
 if(typeof profile!=='string'||! /^[1-9]$/.test(profile))throw Error('Unknown ELM profile');
 return ['ATZ','ATE0','ATL0','ATS1',...(Number(profile)<6?['ATH0']:['ATH1','ATCAF1']),'ATSP'+profile];
}
function parseAdapter(response,profile){
 setup(profile);
 if(Number(profile)>=6)return frames(response);
 // Legacy ELM profiles use header-free OBD payloads. Never infer ECU addresses.
 const out=[],errors=[];
 for(const line of response.split(/[\r\n]+/)){
  const data=line.toUpperCase().replace(/\s/g,'').replace(/^BUSINIT:OK/,'');
  if(!data)continue;
  if(!/^(?:[0-9A-F]{2}){2,255}$/.test(data)){errors.push(line);continue}
  out.push({ecu:'Unattributed',bytes:data.match(/../g).map(x=>parseInt(x,16))})
 }
 return {out,errors}
}
const defs={};
function add(ids,names,unit,fn=x=>x,n=1){ids.split(' ').forEach((id,i)=>defs[id]=[names.split('|')[i],unit,fn,n])}
add('04 11 2C 2E 2F 45 47 48 49 4A 4B 4C 52 5B','Engine load|Throttle|Commanded EGR|Purge command|Fuel level|Relative throttle|Throttle B|Throttle C|Accelerator D|Accelerator E|Accelerator F|Throttle command|Ethanol|Hybrid battery PID 5B (not a health test)','%',x=>x*100/255);
add('05 0F 46 5C','Coolant|Intake air|Ambient air|Oil temperature','°C',x=>x-40);
add('06 07 08 09 2D','Short fuel trim B1|Long fuel trim B1|Short fuel trim B2|Long fuel trim B2|EGR error','%',x=>(x-128)*100/128);
add('0A','Fuel pressure','kPa',x=>x*3);
add('0B 33','Intake manifold pressure|Barometric pressure','kPa');
add('0C','Engine speed','rpm',x=>x/4,2);
add('0D','Road speed','km/h');
add('0E','Timing advance','°',x=>x/2-64);
add('10','Mass airflow','g/s',x=>x/100,2);
add('1F','Engine run time','s',x=>x,2);
add('21 31','Distance with warning light on|Distance since codes cleared','km',x=>x,2);
add('23 59','Rail gauge pressure|Rail absolute pressure','kPa',x=>x*10,2);
add('30','Warm-ups since clear','cycles');
add('3C 3D 3E 3F','Catalyst B1 S1|Catalyst B2 S1|Catalyst B1 S2|Catalyst B2 S2','°C',x=>x/10-40,2);
add('42','Module supply','V',x=>x/1000,2);
add('4D 4E','Warning light time|Time since clear','min',x=>x,2);
add('5E','Engine fuel rate','L/h',x=>x/20,2);
add('A6','Reported odometer','km',x=>x/10,4);
add('22','Rail pressure relative to manifold','kPa',x=>x*.079,2);
add('32','Evaporative pressure','Pa',x=>(x>32767?x-65536:x)/4,2);
add('43','Absolute load','%',x=>x*100/255,2);
add('44','Commanded equivalence ratio','λ',x=>x/32768,2);
add('53','Absolute evaporative pressure','kPa',x=>x/200,2);
add('54','Evaporative pressure','Pa',x=>x-32767,2);
add('5A','Relative accelerator pedal','%',x=>x*100/255);
add('5D','Injection timing','°',x=>x/128-210,2);
add('61 62','Requested torque|Actual torque','%',x=>x-125);
add('63','Reference torque','Nm',x=>x,2);

function readiness([status,flags,supported,incomplete]){
 const diesel=!!(flags&8);
 const monitors=diesel?['NMHC catalyst','NOx/SCR',null,'Boost',null,'Exhaust sensor','Particulate filter','EGR/VVT']:
 ['Catalyst','Heated catalyst','Evaporative system','Secondary air','A/C refrigerant','Oxygen sensor','Oxygen heater','EGR/VVT'];
 const done=[],waiting=[];
 function record(name,available,pending){if(name&&available)(pending?waiting:done).push(name)}
 ;['Misfire','Fuel system','Components'].forEach((name,i)=>record(name,flags&(1<<i),flags&(16<<i)));
 monitors.forEach((name,i)=>record(name,supported&(1<<i),incomplete&(1<<i)));
 return ['Readiness since clear','MIL '+(status&128?'on':'off')+' · '+(status&127)+' stored · '+(diesel?'compression':'spark')+
  ' · Incomplete: '+(waiting.join(', ')||'none reported')+' · Complete: '+(done.join(', ')||'none reported')];
}
function vehicleInfo(id,a){
 const size={'04':16,'06':4,'0A':20}[id];
 if(!size||!a[0]||a.length!==1+a[0]*size)return null;
 const values=[];
 for(let i=1;i<a.length;i+=size){
  const data=a.slice(i,i+size);
  if(id==='06'){values.push(raw(data).replaceAll(' ',''));continue}
  const text=String.fromCharCode(...data).replace(/^\0+|\0+$/g,'').trim();
  if(!/^[ -~]+$/.test(text))return null;
  values.push(text);
 }
 return [{'04':'Calibration IDs','06':'Calibration verification numbers','0A':'ECU name'}[id],values.join(' · ')]
}
function monitor(id,a){
 // MID, TID, unit/scaling ID, observed, lower limit, upper limit.
 const records=[parseInt(id,16),...a],parts=[];
 if(records.length%9)return null;
 for(let i=0;i<records.length;i+=9){
  if(records[i]!==records[0])return null;
  const word=j=>raw(records.slice(i+j,i+j+2)).replace(' ','');
  parts.push('Test '+hex(records[i+1])+' · scale '+hex(records[i+2])+' · value '+word(3)+' · limits '+word(5)+'–'+word(7));
 }
 return ['Monitor '+id+' · raw hex',parts.join(' / ')]
}
function decode(mode,id,a){
 if(codes[mode]){
  if(!a.length||a.length!==1+2*a[0])return null;
  const list=[];for(let i=1;i<a.length;i+=2){const x=a[i];if(!x&&!a[i+1])return null;list.push('PCBU'[x>>6]+hex(x&63)+hex(a[i+1]))}
  return [codes[mode],list.join(', ')||'0 returned'];
 }
 if(mode==='09'&&id==='02'&&a.length===18&&a[0]===1){const vin=String.fromCharCode(...a.slice(1));if(/^[A-HJ-NPR-Z0-9]{17}$/.test(vin))return ['VIN',vin]}
 if(mode==='09')return vehicleInfo(id,a);
 if(mode==='06')return monitor(id,a);
 if(mode==='01'&&id==='01'&&a.length===4)return readiness(a);
 if(mode==='02'&&id==='02'&&a.length===2)return ['Freeze frame trigger',a[0]||a[1]?decode('03','',[1,...a])[1]:'No trigger reported'];
 if(['01','02'].includes(mode)){
  const pid=parseInt(id,16),word=(i)=>a[i]*256+a[i+1],fmt=x=>Number(x.toFixed(4));
  if(pid>=0x14&&pid<=0x1B&&a.length===2)return ['Oxygen sensor '+(pid-19),fmt(a[0]/200)+' V · trim '+(a[1]===255?'unavailable':fmt((a[1]-128)*100/128)+' %')];
  if(a.length===4&&((pid>=0x24&&pid<=0x2B)||(pid>=0x34&&pid<=0x3B)))return ['Wideband oxygen sensor '+((pid&15)-3),'λ '+fmt(word(0)/32768)+' · '+(pid<0x30?fmt(word(2)/8192)+' V':fmt(word(2)/256-128)+' mA')];
  if(id==='64'&&a.length===5)return ['Torque at idle and points 1–4',a.map(x=>x-125).join(' / ')+' %'];
 }
 if(!['01','02'].includes(mode)||!defs[id])return null;
 const [name,unit,fn,n]=defs[id];if(a.length!==n)return null;
 return [name,Number(fn(a.reduce((v,x)=>v*256+x,0)).toFixed(3))+' '+unit]
}
function coverage(events){
 const result={};
 for(const e of events){
  for(const ecu of new Set([...(e.expected||[]),...e.rows.map(r=>r.ecu)])){
   const group=result[ecu]??={received:[],missing:[],raw:[]};
   const matches=e.rows.filter(r=>r.ecu===ecu);
   if(!matches.length)group.missing.push(e.cmd);
   else {group.received.push(e.cmd);if(matches.some(r=>r.kind==='raw'))group.raw.push(e.cmd)}
  }
 }
 return result;
}
async function scan(send,log,{cycles=0,onSample=()=>{},profile='6',parse=parseAdapter,refreshPending=false}={}){
 setup(profile);const legacy=Number(profile)<6;
 const live=new Map();
 async function get(mode,pid,expected=[],cycle=0){
  const id=pid===undefined?'':hex(pid),cmd=mode+id+(mode==='02'?'00':'');
  const response=await send(cmd),{out,errors}=await parse(response,profile),rows=[];
  for(const {ecu,bytes} of out){
   const header=[parseInt(mode,16)+64];if(id)header.push(pid);if(mode==='02')header.push(0);
   if(header.some((x,i)=>bytes[i]!==x)||bytes.length<=header.length){errors.push(ecu+' unexpected reply '+raw(bytes));continue}
   const a=bytes.slice(header.length),bitmap=id!==''&&pid%32===0;
   if(bitmap&&a.length!==4){errors.push(ecu+' malformed support mask');continue}
   let legacyCodes=null;
   if(legacy&&codes[mode]&&a.length%2===0){
    const pairs=[];
    for(let i=0;i<a.length;i+=2)if(a[i]||a[i+1])pairs.push(a[i],a[i+1]);
    legacyCodes=decode(mode,id,[pairs.length/2,...pairs]);
   }
   const result=legacy&&codes[mode]?legacyCodes:bitmap?['Support mask',raw(a)]:decode(mode,id,a);
   rows.push({ecu,data:a,name:result?.[0]||modes[mode]+' · '+id,value:result?.[1]||raw(a),kind:bitmap?'mask':result&&mode!=='06'?'decoded':'raw'});
  }
  for(const ecu of expected)if(!rows.some(r=>r.ecu===ecu))errors.push(ecu+' advertised this request but did not return matching data');
  const event={time:new Date().toISOString(),cmd,mode,response,rows,errors,expected,cycle};
  if(cycle)onSample(event);else log(event);
  return rows
 }
 for(const mode of (legacy?['01','03','07','02']:['01','03','07','0A','09','02','06'])){
  if(codes[mode]){await get(mode);continue}
  let next=[];
  for(let base=0;base<=224;base+=32){
   const masks=await get(mode,base,next);
   if(!masks.length){if(!base&&mode==='01')throw Error('No valid support response. Check ignition, adapter and vehicle protocol.');break}
   const sources=i=>[...new Set(masks.filter(r=>r.data[i>>3]&(128>>(i%8))).map(r=>r.ecu))];
   for(let i=0;i<31;i++){
    const expected=sources(i),pid=base+i+1;
    if(!expected.length)continue;
    await get(mode,pid,expected);
    if(mode==='01')live.set(pid,expected);
   }
   next=sources(31);if(!next.length)break;
  }
 }
 for(let c=1;c<=Math.min(10,cycles);c++){
  for(const [pid,expected] of live)await get('01',pid,expected,c);
 }
 if(refreshPending&&cycles>0)await get('07');
}
function signal(id){
 const n=parseInt(id,16);
 if(n>=20&&n<=27)return 'Oxygen sensor '+(n-19);
 if((n>=36&&n<=43)||(n>=52&&n<=59))return 'Wideband oxygen sensor '+((n&15)-3);
 return id==='64'?'Engine torque at different speeds':defs[id]?.[0]
}
return {frames,scan,decode,modes,coverage,setup,parseAdapter,signal}
})();
if(typeof module!=='undefined')module.exports=OBD;
