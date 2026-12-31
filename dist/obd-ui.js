'use strict';
const el=id=>document.getElementById(id);
let capture,abort,active=false;
const virtual=document.documentElement.dataset.simulator==='true';
function labelLab(name){
 el('simLabel').hidden=false;
 el('simLabel').textContent='SIMULATION · '+name+' · No vehicle data';
}
if(virtual){
 labelLab('python-can');
 el('labControls').hidden=false;
 el('cycles').value='5';
 el('scenario').onchange=()=>{
  if(Number(el('scenario').value)>=5)el('cycles').value='5';
  say('Run a scan to replace the previous results.');
 };
 el('start').textContent='Run virtual scan';
 el('adapterTitle').textContent='Virtual ELM327';
 el('adapterHelp').textContent='Two virtual ECUs · profile 6 · no USB connection required.';
 el('protocol').value='6';el('baud').disabled=el('protocol').disabled=true;
}
const say=s=>el('message').textContent=s;
function node(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
const requestLabel=cmd=>Labels.title(cmd,OBD.signal);
const withCode=cmd=>requestLabel(cmd)+' ('+cmd+')';
const ecuName=id=>Labels.controller(id,virtual);
function draw(){
 const events=capture?.events||[],rows=events.flatMap(x=>x.rows),filter=el('filter').value,q=el('query').value.toLowerCase();
 el('info').textContent=(Number(capture?.profile)<6?'No ECU attribution · ':new Set(rows.map(x=>x.ecu)).size+' responding IDs · ')+rows.filter(x=>x.kind==='decoded').length+' decoded · '+events.filter(x=>x.errors.length||!x.rows.length).length+' requests with issues';
 const coverage=OBD.coverage(events);
 if(capture)capture.coverage=coverage;
 el('coverage').replaceChildren();
 for(const [ecu,g] of Object.entries(coverage)){
  const item=node('details','');
  item.append(node('summary',ecuName(ecu)+' · '+g.received.length+' replies · '+g.missing.length+' missing · '+g.raw.length+' raw'));
  item.append(node('p','Missing advertised requests: '+(g.missing.map(withCode).join(', ')||'none detected')),node('p','Raw requests: '+(g.raw.map(withCode).join(', ')||'none')),node('p','Received: '+g.received.map(withCode).join(', ')));
  el('coverage').append(item)
 }
 const list=document.createDocumentFragment();
 for(const event of events){
  const a=node('article',''),bad=event.errors.length||!event.rows.length;
  if(filter==='error'&&!bad)continue;
  const shown=event.rows.filter(r=>!filter||filter==='error'||r.kind===filter);
  if(!shown.length&&filter&&filter!=='error')continue;
  const heading=node('h4',requestLabel(event.cmd));
  const chip=node('button',event.cmd);chip.type='button';chip.className='code-chip';chip.setAttribute('aria-label','Explain '+event.cmd);
  heading.append(chip);a.append(heading);
  for(const r of shown){
   const line=node('div','');line.className='line';
   let label=ecuName(r.ecu),value=Labels.value(r.value);
   if(r.kind==='mask')value=Labels.mask(r.data);
   if(r.kind==='raw')value='Reply received · decoding unavailable';
   if(event.cmd==='0101')value=value.replace('MIL ','Check-engine light ').replace(' · spark',' · spark ignition').replace(' · compression',' · compression ignition');
   if(event.cmd==='1902FF'&&r.name.startsWith('UDS ')&&r.data.length===4){
    label+=' · '+r.name;
    if(virtual&&r.name==='UDS 012300')value=Labels.value('P0123')+' · '+value;
   }
   line.append(node('small',label),node('strong',value));a.append(line)
  }
  if(bad){
   const issue=node('p',event.rows.length?'Some replies are missing or invalid':'No usable reply for this request');
   issue.className='issue';a.append(issue);
  }
  Guide.append(a,event,shown,virtual);
  const d=node('details','');d.append(node('summary','Technical details · '+event.time.slice(11,19)+' UTC'));
  d.append(node('small',OBD.modes[event.mode]+' · '+event.cmd));
  for(const r of shown)d.append(node('p',r.ecu+' · '+r.name+' · '+r.value));
  for(const error of event.errors)d.append(node('p',error));
  d.append(node('pre',event.response));a.append(d);
  if(a.textContent.toLowerCase().includes(q))list.append(a);
 }
 el('results').replaceChildren(list.childNodes.length?list:node('p',events.length?'No matching records.':'No vehicle data yet.'));
}
Guide.setup(draw);
el('query').oninput=el('filter').onchange=draw;
el('save').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(capture,null,2)],{type:'application/json'}));a.download=(capture.source==='simulation'?'simulation-':'vehicle-')+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
};
el('stop').onclick=()=>abort?.abort();
async function run(){
 if(active)return;
 let port,reader,writer,opened=false;
 el('scenario').disabled=true;el('finding').replaceChildren();
 active=true;abort=new AbortController();const signal=abort.signal;
 const baudRate=Number(el('baud').value),profile=el('protocol').value;
 for(const id of ['start','baud','protocol','uds','cycles','vehicleReads'])el(id).disabled=true;
 try{
  const setup=OBD.setup(profile);
  port=virtual?{}:await navigator.serial.requestPort();
  capture={source:virtual?'simulation':'web-serial',started:new Date().toISOString(),baudRate,profile,setup:[],events:[],samples:[],cycles:Number(el('cycles').value),status:'Opening port'};
  el('save').disabled=true;el('stop').hidden=false;el('history').hidden=true;draw();
  if(!virtual){await port.open({baudRate});opened=true;
  reader=port.readable.getReader();writer=port.writable.getWriter();}
  const decoder=new TextDecoder(),encoder=new TextEncoder();
  const uds=el('uds').checked;
  capture.udsRequested=uds;
  const extended=virtual&&profile==='6'&&el('vehicleReads').checked;
  if(extended)capture.trainingProfile='RAV4 example · 700/708';
  const local=['127.0.0.1','localhost'].includes(location.hostname);
  capture.decoder=local?'local Node API':'browser';
  async function parse(response,profile){
   if(!local)return OBD.parseAdapter(response,profile);
   const result=await fetch('/api/decode',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({protocol:'elm',profile,response}),signal});
   if(!result.ok){capture.interrupted={response};throw Error('Local decoder unavailable. Restart the scanner server.')}
   return result.json()
  }
  async function send(cmd){
   if(signal.aborted)throw Error('Stopped');
   if(!VehicleReads.permitted(virtual,profile,extended,cmd)&&!(uds&&profile==='6'&&(['ATSH7E0','ATSH7DF','1902FF'].includes(cmd)||Object.keys(Advanced.ids).some(id=>cmd==='22'+id)))&&!setup.includes(cmd)&&!/^(?:0[37A]|02[0-9A-F]{2}00)$/.test(cmd)&&!/^(01|06|09)[0-9A-F]{2}$/.test(cmd))throw Error('Request blocked');
   say('Reading '+cmd+' · '+capture.events.length+' requests logged');
   if(virtual){
    const reply=await fetch('/api/sim',{method:'POST',headers:{'X-ELM':cmd==='ATZ'?'SIM'+el('scenario').value:cmd},signal});
    if(!reply.ok)throw Error('Emulator unavailable. Check Python dependencies and npm run sim.');
    return reply.text()
   }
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
   if(cmd==='ATZ'){
    const tag=response.match(/UAC-SIM [a-z-]+/i);
    if(tag){capture.source='simulation';capture.scenario=tag[0];labelLab(tag[0])}
    else if(virtual)throw Error('Simulator identity missing');
    else el('simLabel').hidden=true;
   }
   if(cmd==='ATZ'?!/ELM327|OBDLink|STN\d/i.test(response):!/(^|[\r\n])OK$/i.test(response))throw Error('Adapter setup failed at '+cmd)
  }
  await OBD.scan(send,e=>{capture.events.push(e);if(capture.events.length%5===1)draw()},{
   profile,parse,refreshPending:virtual,cycles:capture.cycles,onSample:e=>{
    capture.samples.push(e);say('Sweep '+e.cycle+' / '+capture.cycles+' · '+capture.samples.length+' requests recorded')
   }
  });
  if(extended){
   const card=node('article','');
   card.append(node('h3','RAV4 training profile · Controller 708'));
   el('finding').append(card);
   await VehicleReads.run(async cmd=>{
    const answer=await send(cmd);
    if(cmd.startsWith('AT'))capture.setup.push({cmd,response:answer});
    return answer;
   },event=>{
    capture.events.push(event);
    for(const row of event.rows){
     const line=node('div','');line.className='line';
     line.append(node('b',row.name),node('strong',row.value));card.append(line);
    }
    if(event.errors.length)card.append(node('p',event.errors[0]+' · remaining profile reads stopped'));
   },OBD.frames);
   card.append(node('small','One odometer source cannot establish mileage authenticity. Voltage alone cannot establish battery health.'));
  }
  if(uds&&profile==='6'){
   await Advanced.identify(async cmd=>{
    const response=await send(cmd);
    if(cmd.startsWith('AT')){
     capture.setup.push({cmd,response});
     if(response!=='OK')throw Error('Adapter rejected header selection');
    }
    return response
   },e=>capture.events.push(e),OBD.frames,true)
  }
  if(virtual){
   capture.airpath=airpath(capture.events,capture.samples);
   for(const report of capture.airpath)showAirpath(report);
  }
  capture.status='Scan finished. Review coverage and missing replies below.';
 }catch(e){
  const error=signal.aborted?'Stopped by user':e.name==='NotFoundError'?'No port selected':e.message;
  if(port&&capture)capture.status=error;else say(error);
 }finally{
  try{await reader?.cancel()}catch{}
  reader?.releaseLock();writer?.releaseLock();
  let closed=true;if(opened)try{await port.close()}catch{closed=false}
  if(port&&capture){capture.ended=new Date().toISOString();say(capture.status+(closed?' · Disconnected':' · Verify adapter disconnect'));el('save').disabled=false;draw();showHistory()}
  el('scenario').disabled=false;active=false;el('stop').hidden=true;for(const id of ['start','baud','protocol','uds','cycles','vehicleReads'])el(id).disabled=false;if(virtual)el('baud').disabled=el('protocol').disabled=true;syncProfile();
 }
}
el('start').onclick=run;
if(!virtual&&!navigator.serial){el('start').disabled=true;say('Web Serial unavailable. Open this page directly in desktop Chrome or Edge over HTTPS.')}
draw();

function syncProfile(){const locked=el('protocol').value!=='6';el('legacy').hidden=Number(el('protocol').value)>=6;el('uds').disabled=locked;if(locked)el('uds').checked=false}
el('protocol').onchange=syncProfile;

function showHistory(){
 const picker=el('trace'),series=new Map();
 for(const e of [...capture.events,...capture.samples]){
  if(e.mode!=='01'||parseInt(e.cmd.slice(2),16)%32===0)continue;
  for(const ecu of new Set([...(e.expected||[]),...e.rows.map(r=>r.ecu)])){
   const key=ecu+' · '+e.cmd,r=e.rows.find(r=>r.ecu===ecu);
   if(!series.has(key))series.set(key,{name:key,lines:[]});
   const entry=series.get(key);
   entry.name=withCode(e.cmd)+' · '+ecuName(ecu);
   entry.lines.push([e.cycle||0,e.time,r?.value??'Missing']);
  }
 }
 const data=Array.from(series.values());
 picker.replaceChildren(...data.map(entry=>node('option',entry.name)));
 el('history').hidden=!capture.samples.length||!data.length;
 picker.onchange=()=>{
  const entry=data[picker.selectedIndex];el('samples').replaceChildren();
  for(const [cycle,time,value] of entry?.lines||[]){
   const row=node('div','');row.className='line';
   row.append(node('small',(cycle?'Sweep '+cycle:'Initial')+' · '+time.slice(11,23)+' UTC'),node('strong',value));
   el('samples').append(row);
  }
 };
 picker.onchange()
}

syncProfile();

function showAirpath({ecu,points,peak,flagged}){
 const card=node('article','');
 const title=flagged?'Possible insufficient EGR flow':points.length<6?'Collect at least five extra sweeps':'No sustained EGR pattern detected';
 card.append(node('h3',ecu+' · '+title));
 card.append(node('p','Exhaust gas recirculation (EGR) returns some exhaust to the intake. At steady speed, reduced recirculation can leave more room for fresh air.'));
 const table=node('table','');table.style.cssText='width:100%;text-align:right;font-size:0.86rem';
 const head=table.createTHead().insertRow();
 for(const title of ['Step','rpm','Fresh g/s','EGR %','Error %'])head.append(node('th',title));
 const body=table.createTBody();
 for(const p of points){
  const row=body.insertRow();
  for(const v of [p.cycle,p['010C'],p['0110'],p['012C'],p['012D']])row.insertCell().textContent=v;
 }
 const wrap=node('div','');wrap.style.overflowX='auto';wrap.append(table);card.append(wrap);
 card.append(node('p','Longest run of negative EGR error (−30% or below) with fresh airflow up at least 5% from baseline, similar RPM and equal or higher EGR command: '+peak+' sweeps. Three trigger this training rule.'));
 if(flagged)card.append(node('p','Compare valve feedback with the command and verify airflow readings. A restricted passage, sticking valve or sensor bias could produce this pattern. The readings alone cannot identify a failed part.'));
 const codes=capture.events.filter(e=>e.cmd==='07').map(e=>e.rows.find(r=>r.ecu===ecu)?.value??'Unknown');
 card.append(node('strong','Pending codes · '+codes.map(Labels.value).join(' → ')));
 if(codes.includes('P0401'))card.append(Guide.guide('P0401','Explore P0401 · EGR system'));
 el('finding').append(card);
}
