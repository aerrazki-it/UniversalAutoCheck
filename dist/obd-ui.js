'use strict';
const el=id=>document.getElementById(id);
let capture,abort,active=false;
const virtual=document.documentElement.dataset.simulator==='true';
function labelLab(name){
 el('simLabel').hidden=false;
 el('simLabel').textContent='SIMULATION · '+name+' · No vehicle data';
}
if(virtual){
 el('labControls').hidden=false;
 el('start').textContent='Run virtual scan';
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
const scenarios=[
 'Baseline readings with no fault codes deliberately introduced.',
 'The throttle sensor reports a high signal. Look for P0123 and explore the sensor circuit.',
 'One controller stops replying. See how an unavailable reading differs from a zero value.',
 'A vehicle identification message arrives out of order. The scanner should reject the incomplete VIN.',
 'Compare fresh airflow and exhaust gas recirculation (EGR) during a steady reference drive.',
 'EGR flow becomes restricted. Watch the airflow change and check when pending code P0401 appears.'
];
function resetResults(){
 capture=null;
 for(const id of ['finding','faults'])el(id).replaceChildren();
 el('history').hidden=true;el('save').disabled=true;
 el('query').value='';el('filter').value='';
 draw();
}
function describe(){
 const key=el('vehicle').value;
 el('currentVehicle').textContent=Workspace.vehicles[key];
 el('scope').textContent=key==='rav4'?'Training profile with two model-specific readings and a generic engine simulation.':'Generic engine exercise for this model. Manufacturer-specific readings are unavailable.';
 el('extras').hidden=key!=='rav4';
 el('scenarioHelp').textContent=scenarios[Number(el('scenario').value)-1];
}
function settings(){
 return {vehicle:el('vehicle').value,scenario:Workspace.names[Number(el('scenario').value)-1],
  cycles:Number(el('cycles').value),uds:el('uds').checked,vehicleReads:el('vehicle').value==='rav4'&&el('vehicleReads').checked};
}
function present(){
 el('faults').replaceChildren();el('finding').replaceChildren();
 const summary=capture.summary||Report.summarize(capture.events);
 capture.summary=summary;
 el('faults').append(node('h3','Fault summary'));
 if(!summary.faults.length)el('faults').append(node('p',summary.checked.length?'No standard fault codes returned by the checks that replied. Other systems may still need inspection.':'No standard fault check could be confirmed.'));
 for(const f of summary.faults){
  const card=node('article','');
  card.append(node('small',f.status+' · '+ecuName(f.ecu)),node('h3',f.code+' · '+f.title),node('p',f.explanation),Guide.guide(f.code,'Explore the components'));
  el('faults').append(card);
 }
 if(summary.issues.length){
  const b=node('button','Review '+summary.issues.length+' requests with missing or invalid replies');
  b.onclick=()=>{el('query').value='';el('filter').value='error';draw();el('results').scrollIntoView()};
  el('faults').append(b);
 }
 if(capture.trainingProfile){
  const card=node('article','');
  card.append(node('h3','Odometer and electrical supply'));
  for(const e of capture.events.filter(e=>['220103','221002'].includes(e.cmd))){
   const line=node('div','');line.className='line';
   line.append(node('b',requestLabel(e.cmd)),node('strong',e.rows[0]?.value||'Unavailable'));card.append(line);
  }
  card.append(node('small','A single counter cannot confirm mileage history. Supply voltage alone cannot establish battery health.'));
  el('finding').append(card);
 }
 for(const report of capture.airpath||[])showAirpath(report);
 el('save').disabled=false;draw();showHistory();
}
function restore(){
 const key=Workspace.selected(),saved=Workspace.read('preferences'),last=Workspace.read('result');
 el('vehicle').value=key;
 const scenario=saved?.scenario||document.documentElement.dataset.scenario;
 el('scenario').value=String(Math.max(1,Workspace.names.indexOf(scenario)+1));
 el('cycles').value=String(saved?.cycles??5);
 el('uds').checked=!!saved?.uds;
 el('vehicleReads').checked=key==='rav4'&&(saved?.vehicle===key?saved.vehicleReads:true);
 describe();resetResults();
 if(last?.data?.source==='simulation'&&last.data.vehicle===key&&JSON.stringify(settings())===JSON.stringify(last.settings)){
  capture=last.data;present();say('Last scan in this tab · '+new Date(capture.ended).toLocaleTimeString());
 }else say('Choose a scenario and run a scan.');
}
function initWorkspace(){
 if(!virtual){
  el('practice').hidden=true;
  for(const link of document.querySelectorAll('a[href*="catalog.html"],a[href*="protocols.html"]')){
   link.href+='?from=usb';link.target='_blank';link.rel='noopener';
  }
  return;
 }
 el('simLabel').hidden=false;el('simLabel').textContent='Simulation · Training data only · No vehicle connected';
 el('serialSettings').hidden=true;
 el('adapterTitle').textContent='Set up your scan';
 el('adapterHelp').textContent='Choose the vehicle and the condition you want to investigate.';
 for(const [key,name] of Object.entries(Workspace.vehicles)){
  const option=node('option',name);option.value=key;el('vehicle').append(option);
 }
 for(const id of ['vehicle','scenario','cycles','uds','vehicleReads'])el(id).onchange=()=>{
  if(id==='vehicle'){
   Workspace.select(el('vehicle').value);el('vehicleReads').checked=el('vehicle').value==='rav4';
   el('guideSource').value='';el('guideSource').onchange?.();
  }
  if(id==='scenario'&&Number(el('scenario').value)>=5)el('cycles').value='5';
  Workspace.write('preferences',settings());Workspace.write('result',null);
  describe();resetResults();say('Settings changed. Run a new scan.');
 };
 restore();
 window.addEventListener('pageshow',event=>{if(event.persisted&&!active)restore()});
}
async function simulate(){
 const config=settings();
 Workspace.write('preferences',config);Workspace.write('result',null);
 resetResults();say('Reading the virtual controllers…');
 const response=await fetch('/api/v1/scans',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(config),signal:abort.signal});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Scan failed');
 if(data.source!=='simulation'||data.vehicle!==config.vehicle||data.scenario!==config.scenario)throw Error('Unexpected scan identity');
 capture=data;Workspace.write('result',{settings:config,data});
}

el('stop').onclick=()=>abort?.abort();
async function run(){
 if(active)return;
 let port,reader,writer,opened=false;
 el('scenario').disabled=true;el('vehicle').disabled=true;
 active=true;abort=new AbortController();const signal=abort.signal;
 const baudRate=Number(el('baud').value),profile=el('protocol').value;
 for(const id of ['start','baud','protocol','uds','cycles','vehicleReads'])el(id).disabled=true;
 try{
  if(virtual){el('stop').hidden=false;await simulate();return}
  const setup=OBD.setup(profile);
  port=await navigator.serial.requestPort();
  resetResults();
  capture={source:'web-serial',version:1,vehicle:null,started:new Date().toISOString(),baudRate,profile,setup:[],events:[],samples:[],cycles:Number(el('cycles').value),status:'Opening port'};
  el('save').disabled=true;el('stop').hidden=false;el('history').hidden=true;draw();
  await port.open({baudRate});opened=true;
  reader=port.readable.getReader();writer=port.writable.getWriter();
  const decoder=new TextDecoder(),encoder=new TextEncoder();
  const uds=el('uds').checked;
  capture.udsRequested=uds;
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
   if(!(uds&&profile==='6'&&(['ATSH7E0','ATSH7DF','1902FF'].includes(cmd)||Object.keys(Advanced.ids).some(id=>cmd==='22'+id)))&&!setup.includes(cmd)&&!/^(?:0[37A]|02[0-9A-F]{2}00)$/.test(cmd)&&!/^(01|06|09)[0-9A-F]{2}$/.test(cmd))throw Error('Request blocked');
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
   if(cmd==='ATZ'){
    const tag=response.match(/UAC-SIM [a-z-]+/i);
    if(tag){capture.source='simulation';capture.scenario=tag[0];labelLab(tag[0])}
    else el('simLabel').hidden=true;
   }
   if(cmd==='ATZ'?!/ELM327|OBDLink|STN\d/i.test(response):!/(^|[\r\n])OK$/i.test(response))throw Error('Adapter setup failed at '+cmd)
  }
  await OBD.scan(send,e=>{capture.events.push(e);if(capture.events.length%5===1)draw()},{
   profile,parse,refreshPending:virtual,cycles:capture.cycles,onSample:e=>{
    capture.samples.push(e);say('Sweep '+e.cycle+' / '+capture.cycles+' · '+capture.samples.length+' requests recorded')
   }
  });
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
  capture.status='Scan finished. Review coverage and missing replies below.';
 }catch(e){
  const error=signal.aborted?'Stopped by user':e.name==='NotFoundError'?'No port selected':e.message;
  if(port&&capture)capture.status=error;else say(error);
 }finally{
  try{await reader?.cancel()}catch{}
  reader?.releaseLock();writer?.releaseLock();
  let closed=true;if(opened)try{await port.close()}catch{closed=false}
  if(virtual&&capture){say(capture.status);present()}
  if(port&&capture){capture.ended=new Date().toISOString();say(capture.status+(closed?' · Disconnected':' · Verify adapter disconnect'));present()}
  el('scenario').disabled=false;el('vehicle').disabled=false;active=false;el('stop').hidden=true;for(const id of ['start','baud','protocol','uds','cycles','vehicleReads'])el(id).disabled=false;if(virtual)el('baud').disabled=el('protocol').disabled=true;syncProfile();
 }
}
initWorkspace();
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
