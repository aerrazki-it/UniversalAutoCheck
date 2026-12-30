'use strict';
const OBD=(()=>{
const hex=n=>n.toString(16).toUpperCase().padStart(2,'0'), raw=a=>a.map(hex).join(' ');
const codes={'03':'Stored codes','07':'Pending codes','0A':'Permanent codes'};
const modes={'22':'UDS identification','01':'Current data','02':'Freeze frame 0','06':'Monitor tests','09':'Vehicle information',...codes};
function frames(text){
 const out=[],pending=new Map(),errors=[];
 for(const line of text.toUpperCase().split(/[\r\n]+/)){
  const s=line.replace(/\s/g,'').replace(/^SEARCHING\.*|^BUSINIT:OK/,'');
  if(!s)continue;
  const match=s.match(/^(7E[89A-F]|18DAF1[0-9A-F]{2})((?:[0-9A-F]{2}){2,8})$/);
  if(!match){errors.push(line);continue}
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
function decode(mode,id,a){
 if(codes[mode]){
  if(!a.length||a.length!==1+2*a[0])return null;
  const list=[];for(let i=1;i<a.length;i+=2){const x=a[i];if(!x&&!a[i+1])return null;list.push('PCBU'[x>>6]+hex(x&63)+hex(a[i+1]))}
  return [codes[mode],list.join(', ')||'0 returned'];
 }
 if(mode==='09'&&id==='02'&&a.length===18&&a[0]===1){const vin=String.fromCharCode(...a.slice(1));if(/^[A-HJ-NPR-Z0-9]{17}$/.test(vin))return ['VIN',vin]}
 if(mode==='01'&&id==='01'&&a.length===4)return ['Malfunction indicator',(a[0]&128?'On':'Off')+' · '+(a[0]&127)+' stored'];
 if(!['01','02'].includes(mode)||!defs[id])return null;
 const [name,unit,fn,n]=defs[id];if(a.length!==n)return null;
 return [name,Number(fn(a.reduce((v,x)=>v*256+x,0)).toFixed(3))+' '+unit]
}
async function scan(send,log){
 async function get(mode,pid){
  const id=pid===undefined?'':hex(pid),cmd=mode+id+(mode==='02'?'00':'');
  const response=await send(cmd),{out,errors}=frames(response),rows=[];
  for(const {ecu,bytes} of out){
   const header=[parseInt(mode,16)+64];if(id)header.push(pid);if(mode==='02')header.push(0);
   if(header.some((x,i)=>bytes[i]!==x)||bytes.length<=header.length){errors.push(ecu+' unexpected reply '+raw(bytes));continue}
   const a=bytes.slice(header.length),bitmap=id!==''&&pid%32===0;
   if(bitmap&&a.length!==4){errors.push(ecu+' malformed support mask');continue}
   const result=bitmap?['Support mask',raw(a)]:decode(mode,id,a);
   rows.push({ecu,data:a,name:result?.[0]||modes[mode]+' · '+id,value:result?.[1]||raw(a),kind:bitmap?'mask':result?'decoded':'raw'});
  }
  log({time:new Date().toISOString(),cmd,mode,response,rows,errors});return rows
 }
 for(const mode of ['01','03','07','0A','09','02','06']){
  if(codes[mode]){await get(mode);continue}
  for(let base=0;base<=224;base+=32){
   const masks=await get(mode,base);
   if(!masks.length){if(!base&&mode==='01')throw Error('No valid CAN support response. Check ignition, adapter and CAN profile.');break}
   const has=i=>masks.some(r=>r.data[i>>3]&(128>>(i%8)));
   for(let i=0;i<31;i++)if(has(i))await get(mode,base+i+1);
   if(!has(31))break;
  }
 }
}
return {frames,scan,decode,modes}
})();
if(typeof module!=='undefined')module.exports=OBD;
