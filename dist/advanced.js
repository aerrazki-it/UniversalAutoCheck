'use strict';
const Advanced=(()=>{
const ids={F190:'VIN',F187:'Manufacturer spare part number',F189:'Manufacturer software version',F191:'Manufacturer hardware number',F18C:'ECU serial number'};
const hex=a=>a.map(x=>x.toString(16).toUpperCase().padStart(2,'0')).join(' ');
function faultStatus(bytes){
 if(bytes.length<3||bytes[0]!==0x59||bytes[1]!==2||(bytes.length-3)%4)return null;
 const flags=['failed','failed this cycle','pending','confirmed','test incomplete since clear','failed since clear','test incomplete this cycle','warning requested'];
 const rows=[],mask=bytes[2];
 if(!mask)return null;
 for(let i=3;i<bytes.length;i+=4){
  const data=bytes.slice(i,i+4),status=data[3]&mask;
  if(!status)return null;
  rows.push({name:'UDS '+hex(data.slice(0,3)).replaceAll(' ',''),data,kind:'decoded',value:flags.filter((_,j)=>status&(1<<j)).join(' · ')});
 }
 return rows.length?rows:[{name:'UDS status query',value:'0 matching records',data:[mask],kind:'decoded'}];
}
async function identify(send,log,parser,includeFaults=false){
 await send('ATSH7E0');
 try{
 for(const [id,name] of Object.entries(ids)){
  const cmd='22'+id,response=await send(cmd),{out,errors}=parser(response),rows=[];
  let denied=false;
  for(const {ecu,bytes:b} of out){
   if(ecu!=='7E8'){errors.push('Unexpected responder '+ecu);continue}
   if(b[0]===127&&b[1]===34){
    const why={17:'Service unavailable',18:'Subfunction unavailable',34:'Conditions unmet',49:'Identifier unavailable',51:'Access denied',52:'Authentication required',120:'Response pending'}[b[2]];
    errors.push(why||'Negative response '+hex(b));if(b[2]!==49)denied=true;continue
   }
   if(b.length<4||b[0]!==98||b[1]*256+b[2]!==parseInt(id,16)){errors.push('Mismatched or incomplete identifier');continue}
   const data=b.slice(3),s=String.fromCharCode(...data).replace(/\0+$/,'').trim();
   const readable=id==='F190'?data.length===17&&/^[A-HJ-NPR-Z0-9]{17}$/.test(s):/^[ -~]+$/.test(s);
   rows.push({ecu,data,name,value:readable?s:hex(data),kind:readable?'decoded':'raw'})
  }
  log({cmd,mode:'22',time:new Date().toISOString(),response,errors,rows});
  if(denied||!out.length||errors.some(x=>!x.endsWith('Identifier unavailable')))return;
 }
 if(includeFaults){
  const cmd='1902FF',response=await send(cmd),{out,errors}=parser(response),rows=[];
  for(const {ecu,bytes} of out){
   const records=ecu==='7E8'?faultStatus(bytes):null;
   if(!records)errors.push(ecu+' unexpected or refused fault status reply: '+hex(bytes));
   else rows.push(...records.map(r=>({...r,ecu})));
  }
  log({cmd,mode:'19',time:new Date().toISOString(),response,errors,rows,expected:['7E8']})
 }
 }finally{await send('ATSH7DF')}
}
function split(line,delimiter){
 const cells=[];let value='',quoted=false;
 for(let i=0;i<line.length;i++){
  const c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++}else quoted=!quoted}
  else if(!quoted&&c===delimiter){cells.push(value.trim());value=''}else value+=c
 }
 if(quoted)throw Error('Multiline or incomplete quoted field. Export one sample per line.');
 return [...cells,value.trim()]
}
function parse(text){
 const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/).filter(l=>l.trim());
 if(lines.length<2||lines.length>50001)throw Error('Choose a CSV with headings and up to 50,000 samples.');
 const marker=lines.findIndex(l=>/^"?marker"?[,;\t]/i.test(l.trim()));
 const start=Math.max(0,marker),first=lines[start],sep=[',',';','\t'].sort((a,b)=>split(first,b).length-split(first,a).length)[0];
 const table=lines.slice(start).map(l=>split(l,sep)),head=table[0],vcds=marker>=0;
 if(head.length<2||head.length>256||table.length<=(vcds?3:1))throw Error('Unsupported table. Use a single header or VCDS Marker / TIME / STAMP layout.');
 if(vcds&&!table.slice(1,3).some(r=>r.some(x=>/^stamp$/i.test(x))))throw Error('Check VCDS headers. Export a single recording with TIME and STAMP rows.');
 const rows=table.slice(vcds?3:1);
 if(rows.some(r=>Math.abs(r.length-head.length)>1||/^marker$/i.test(r[0])))throw Error('Inconsistent columns or multiple sessions. Export one session per file.');
 const signals=[];
 head.forEach((h,i)=>{
  const label=vcds?table[1][i]:h;
  if((vcds&&/^time$/i.test(h))||!label||/^(marker|time|stamp|timestamp|time \(s\))$/i.test(label))return;
  const unit=vcds?table[2][i]||'':'',values=[];
  let min=Infinity,max=-Infinity,last=null;
  for(const r of rows){
   const s=r[i]||'',n=/^[+-]?\d+(?:[.,]\d+)?$/.test(s)?Number(s.replace(',','.')):NaN;
   values.push(Number.isFinite(n)?n:null);
   if(Number.isFinite(n)){min=Math.min(min,n);max=Math.max(max,n);last=n}
  }
  if(last!==null)signals.push({label,unit,id:vcds?h:'Column '+(i+1),i,min,max,last,values,time:vcds&&[head[i-1],table[1][i-1]].some(x=>/^time$/i.test(x))?i-1:head.findIndex(x=>/^time(stamp| \(s\))?$/i.test(x))})
 });
 if(!signals.length)throw Error('No numeric channels found. Put units in headings, with numeric samples below.');
 return {rows,signals,vcds,head}
}
return {ids,identify,parse,faultStatus}
})();
if(typeof module!=='undefined')module.exports=Advanced;
