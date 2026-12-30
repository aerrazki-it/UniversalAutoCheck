'use strict';
const el=id=>document.getElementById(id);
let capture,abort,active=false;
const say=s=>el('message').textContent=s;
function node(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
function draw(){
 const events=capture?.events||[],rows=events.flatMap(x=>x.rows),filter=el('filter').value,q=el('query').value.toLowerCase();
 el('info').textContent=new Set(rows.map(x=>x.ecu)).size+' responding IDs · '+rows.filter(x=>x.kind==='decoded').length+' decoded · '+events.filter(x=>x.errors.length||!x.rows.length).length+' requests with issues';
 const list=document.createDocumentFragment();
 for(const event of events){
  const a=node('article',''),bad=event.errors.length||!event.rows.length;
  if(filter==='error'&&!bad)continue;
  const shown=event.rows.filter(r=>!filter||filter==='error'||r.kind===filter);
  if(!shown.length&&filter&&filter!=='error')continue;
  a.append(node('small',event.cmd+' · '+OBD.modes[event.mode]+' · '+event.time.slice(11,19)+' UTC'));
  for(const r of shown){
   const line=node('div','');line.className='line';line.append(node('b',r.ecu+' · '+r.name),node('strong',r.value));a.append(line)
  }
  if(bad)a.append(node('p',event.errors.join(' · ')||'No matching response'));
  const d=node('details','');d.append(node('summary','Adapter response'),node('pre',event.response));a.append(d);
  if(a.textContent.toLowerCase().includes(q))list.append(a);
 }
 el('results').replaceChildren(list.childNodes.length?list:node('p',events.length?'No matching records.':'No vehicle data yet.'));
}
el('query').oninput=el('filter').onchange=draw;
el('save').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(capture,null,2)],{type:'application/json'}));a.download='vehicle-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
};
el('stop').onclick=()=>abort?.abort();
async function run(){
 if(active)return;
 let port,reader,writer,opened=false;
 active=true;abort=new AbortController();const signal=abort.signal;
 const baudRate=Number(el('baud').value),profile=el('protocol').value;
 for(const id of ['start','baud','protocol','uds'])el(id).disabled=true;
 try{
  if(!/^[6789]$/.test(profile))throw Error('Choose a supported CAN profile.');
  port=await navigator.serial.requestPort();
  capture={source:'web-serial',started:new Date().toISOString(),baudRate,profile,setup:[],events:[],status:'Opening port'};
  el('save').disabled=true;el('stop').hidden=false;draw();
  await port.open({baudRate});opened=true;
  reader=port.readable.getReader();writer=port.writable.getWriter();
  const decoder=new TextDecoder(),encoder=new TextEncoder();
  const uds=el('uds').checked;
  capture.udsRequested=uds;
  const setup=['ATZ','ATE0','ATL0','ATS1','ATH1','ATCAF1','ATSP'+profile];
  async function send(cmd){
   if(signal.aborted)throw Error('Stopped');
   if(!(uds&&profile==='6'&&(['ATSH7E0','ATSH7DF'].includes(cmd)||Object.keys(Advanced.ids).some(id=>cmd==='22'+id)))&&!setup.includes(cmd)&&!/^(?:0[37A]|02[0-9A-F]{2}00)$/.test(cmd)&&!/^(01|06|09)[0-9A-F]{2}$/.test(cmd))throw Error('Request blocked');
   say('Reading '+cmd+' · '+capture.events.length+' requests logged');
   let buf='',expired=false;
   const cancel=()=>reader.cancel().catch(()=>{}),timer=setTimeout(()=>{expired=true;cancel()},8000);
   signal.addEventListener('abort',cancel,{once:true});
   try{
    await writer.write(encoder.encode(cmd+'\r'));
    while(!buf.includes('>')){
     const {done,value}=await reader.read();if(done)throw Error(expired?'Adapter timeout':'Connection ended');
     buf+=decoder.decode(value);if(buf.length>65536)throw Error('Response too large');
    }
    if(buf.split('>').length!==2||buf.split('>')[1].trim())throw Error('Unexpected serial data');
    return buf.split('>')[0].trim()
   }catch(e){capture.interrupted={cmd,partial:buf};throw e}
   finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
  }
  for(const cmd of setup){
   const response=await send(cmd);capture.setup.push({cmd,response});
   if(cmd==='ATZ'?!/ELM327|OBDLink|STN\d/i.test(response):!/(^|[\r\n])OK$/i.test(response))throw Error('Adapter setup failed at '+cmd)
  }
  await OBD.scan(send,e=>{capture.events.push(e);if(capture.events.length%5===1)draw()});
  if(uds&&profile==='6'){
   await Advanced.identify(async cmd=>{
    const response=await send(cmd);
    if(cmd.startsWith('AT')){
     capture.setup.push({cmd,response});
     if(response!=='OK')throw Error('Adapter rejected header selection');
    }
    return response
   },e=>capture.events.push(e),OBD.frames)
  }
  capture.status='Scan finished. Review coverage and missing replies below.';
 }catch(e){
  const error=signal.aborted?'Stopped by user':e.name==='NotFoundError'?'No port selected':e.message;
  if(port&&capture)capture.status=error;else say(error);
 }finally{
  try{await reader?.cancel()}catch{}
  reader?.releaseLock();writer?.releaseLock();
  let closed=true;if(opened)try{await port.close()}catch{closed=false}
  if(port&&capture){capture.ended=new Date().toISOString();say(capture.status+(closed?' · Disconnected':' · Verify adapter disconnect'));el('save').disabled=false;draw()}
  active=false;el('stop').hidden=true;for(const id of ['start','baud','protocol','uds'])el(id).disabled=false;syncProfile();
 }
}
el('start').onclick=run;
if(!navigator.serial){el('start').disabled=true;say('Web Serial unavailable. Open this page directly in desktop Chrome or Edge over HTTPS.')}
draw();

function syncProfile(){const locked=el('protocol').value!=='6';el('uds').disabled=locked;if(locked)el('uds').checked=false}
el('protocol').onchange=syncProfile;
