/* Full vehicle assessment. Evidence uses normalized observations, never fault labels.
   Rules are development checks, not OEM limit tables or proof of component condition. */
(function(root){
'use strict';
const sensors=typeof module!=='undefined'&&module.exports?require('./sensor-registry.js'):root.AutoSensors;
const acquisition=typeof module!=='undefined'&&module.exports?require('./acquisition.js'):root.AutoRead;
const categories={
 engine:{label:'Engine',component:'engine',gap:'Compression, oil condition and mechanical wear need separate tests.'},
 emissions:{label:'Emissions & EGR',component:'egr',gap:'DPF condition, gas flow and catalyst performance require service-specific tests.'},
 transmission:{label:'Transmission',component:'transmission',gap:'Clutch wear, fluid condition and mechanical transmission faults are not established.'},
 brakes:{label:'Brakes & ABS',component:'brakes',gap:'Pad/disc wear, fluid condition and stopping performance need a physical inspection.'},
 steering:{label:'Steering & suspension',component:'steering',gap:'Steering play, alignment, joints, dampers and bushes need inspection.'},
 tyres:{label:'Tyres & TPMS',component:'tpms',gap:'Confirm cold placard pressure and check tyre damage, tread and actual TPMS type.'},
 electrical:{label:'Electrical & charging',component:'electrical',gap:'A load test and charging/ground integrity tests are needed to determine battery health.'},
 hybrid:{label:'Hybrid battery & drive',component:'battery',gap:'Capacity, isolation and individual module/cell health require appropriate independent tests.'},
 body:{label:'Body & climate',component:'body',gap:'Accessory operation, leaks and climate performance need functional testing.'},
 safety:{label:'Safety & ADAS',component:'safety',gap:'Restraint readiness, airbag and ADAS calibration cannot be inferred from seatbelt switches.'},
 history:{label:'Mileage integrity',component:'mileage',gap:'ECU replacement, service records and independent history must be checked.'}
};
const id=(g,k)=>'vehicle.'+g+'.'+k;
const extras=['vehicle.tyres.pressureFL','vehicle.tyres.pressureFR','vehicle.tyres.pressureRL','vehicle.tyres.pressureRR','vehicle.history.engine','vehicle.history.gateway'];
const byId=new Map(sensors.definitions.map(d=>[d.id,d]));
const round=(v,n=2)=>+v.toFixed(n);
const tyrePressureState=value=>!Number.isFinite(value)?'unavailable':value<2?'low':'within';
function scanRegistry(profile,fixture){
 return sensors.registry(profile).map(d=>extras.includes(d.id)&&((d.group==='tyres'&&Array.isArray(fixture?.tyres)&&fixture.tyres.length===4)||(d.id===id('history','engine')&&Number.isFinite(fixture?.ecuMileage))||(d.id===id('history','gateway')&&Number.isFinite(fixture?.odo)))?{...d,availability:'Simulated',scanSource:d.group==='tyres'?'Direct pressure test fixture':d.id===id('history','gateway')?'Copied cluster counter fixture':'Independent counter fixture'}:d);
}
function capture(profile,scenario,fixture,options={}){
 const registry=scanRegistry(profile,fixture);
 const defs=Object.fromEntries(registry.map(d=>[d.id,[d.scanSource||d.ecu,d.label,d.unit,d.min,d.max]]));
 const session=new acquisition.ReadingSession('simulation','full-scan:'+profile.brand+':'+profile.name,12,defs);
 for(let tick=1;tick<=6;tick++){
  const records=new Map(sensors.sample(profile,tick,35,scenario).map(r=>[r.id,r]));
  const set=(signal,value)=>{const d=byId.get(signal);if(d&&Number.isFinite(value))records.set(signal,{id:signal,value,unit:d.unit,raw:String(value)})};
  if(profile.type!=='Hybrid'){set(id('emissions','egrCommand'),fixture.egrCommand);set(id('emissions','egrActual'),fixture.egrActual)}
  set(id('history','cluster'),fixture.odo);set(id('history','engine'),fixture.ecuMileage);set(id('history','gateway'),fixture.odo);
  if(Array.isArray(fixture.tyres))['FL','FR','RL','RR'].forEach((k,i)=>set(id('tyres','pressure'+k),fixture.tyres[i]));
  if(profile.modules&&Array.isArray(fixture.blocks)){
   fixture.blocks.forEach(b=>set(id('hybrid','block'+b.id),b.v));
   if(fixture.blocks.length===14&&fixture.blocks.every(b=>Number.isFinite(b.v)))set(id('hybrid','packVoltage'),round(fixture.blocks.reduce((a,b)=>a+b.v,0)));
  }
  for(const signal of options.missing||[]){const r=records.get(signal);if(r)records.set(signal,{...r,value:null,raw:'NO RESPONSE'})}
  session.ingest({source:session.source,fixture:session.fixture,tick,time:new Date().toISOString(),records:[...records.values()]});
 }
 return analyze(registry,session.export());
}
function analyze(registry,trace){
 const frame=trace.frames.at(-1), readings=frame?.readings||[], map=new Map(readings.map(r=>[r.id,r])), checks=[],findings=[];
 const get=signal=>{const r=map.get(signal);return r?.quality==='valid'&&Number.isFinite(r.value)?r.value:null};
 function evaluate(group,key,name,signals,test,describe,finding){
  const values=signals.map(get), missing=values.some(v=>v===null);
  const outcome=missing?'insufficient':test(...values)?'attention':'passed';
  const evidence=signals.map((signal,i)=>({id:signal,label:byId.get(signal)?.label||signal,value:values[i],unit:map.get(signal)?.unit||byId.get(signal)?.unit||'',quality:map.get(signal)?.quality||'unavailable'}));
  const detail=missing?'Required readings unavailable.':describe(...values);
  const c={group,key,name,signals,evidence,outcome,detail};checks.push(c);
  if(outcome==='attention'&&finding){
   const f=typeof finding==='function'?finding(...values):finding;
   findings.push({...f,key,group,detail,evidence,level:'warn',rule:name,certainty:'Observed deviation; cause not confirmed'});
  }
 }
 const p=(g,k)=>id(g,k);
 const has=(g,k)=>registry.some(d=>d.id===p(g,k)&&d.availability==='Simulated');
 evaluate('engine','engine','Cam/crank synchronization',[p('engine','crankSync')],v=>v!==1,v=>v===1?'Synchronization flag present.':'Synchronization flag absent.',{title:'Cam/crank synchronization absent',code:'Synchronization flag',causes:['Timing sensor or circuit fault','Mechanical timing discrepancy','Intermittent signal or acquisition error'],impact:'Starting and combustion control may be affected.',next:'Confirm with waveform and manufacturer timing checks.'});
 evaluate('engine','engine','Manifold pressure tracking',[p('engine','map'),p('engine','boostTarget')],(a,b)=>Math.abs(a-b)>25,(a,b)=>'Observed '+a+' kPa; requested '+b+' kPa; difference '+round(Math.abs(a-b),1)+' kPa.',{title:'Manifold pressure deviation',code:'Pressure tracking',causes:['Air restriction or charge-air leak','Boost control issue','Pressure sensor or reference issue'],impact:'Reduced torque or increased emissions may result.',next:'Check air path and compare requested/actual pressure under controlled load.'});
 if(has('emissions','egrCommand'))evaluate('emissions','egr','EGR position tracking',[p('emissions','egrCommand'),p('emissions','egrActual')],(a,b)=>Math.abs(a-b)>15,(a,b)=>'Commanded '+a+'% · observed '+b+'% · '+round(Math.abs(a-b),1)+' percentage-point difference.',{title:'EGR response deviation',code:'Position mismatch',causes:['Sticking valve or carbon deposits restricting travel','Actuator or linkage problem','Position sensor bias or wiring fault'],impact:'Airflow regulation can be disrupted, producing reduced torque, rough running or higher NOx emissions.',next:'Compare commanded movement, position feedback and fresh-air mass in an EGR sweep. Do not replace the valve on position mismatch alone.'});
 if(has('transmission','gear'))evaluate('transmission','transmission','Selected versus requested gear',[p('transmission','gear'),p('transmission','gearRequest')],(a,b)=>a!==b,(a,b)=>'Selected gear '+a+' · requested gear '+b+'.',{title:'Gear selection disagreement',code:'Gear mismatch',causes:['Transition in progress','Selector feedback error','Transmission control or actuator fault'],impact:'Unexpected gear selection may affect drivability.',next:'Record gear transitions and compare with the correct service information.'});
 evaluate('brakes','brakes','Wheel-speed consistency',['wheelFL','wheelFR','wheelRL','wheelRR'].map(k=>p('brakes',k)),(...v)=>Math.max(...v)-Math.min(...v)>5,(...v)=>'Wheel-speed spread '+round(Math.max(...v)-Math.min(...v),1)+' km/h in this straight-line sample.',{title:'Wheel speeds disagree',code:'Wheel-speed comparison',causes:['Different rolling circumference','Wheel-speed sensor or encoder fault','Actual slip'],impact:'ABS or stability-control interpretation may be affected.',next:'Confirm straight-line operating conditions and inspect sensor signals and tyres.'});
 if(has('tyres','pressureFL'))evaluate('tyres','tpms','Tyre pressure comparison',['FL','FR','RL','RR'].map(k=>p('tyres','pressure'+k)),(...v)=>v.some(x=>tyrePressureState(x)==='low'),(...v)=>['FL','FR','RL','RR'].map((k,i)=>k+' '+v[i]+' bar').join(' · '),(...v)=>{const labels=['Front-left','Front-right','Rear-left','Rear-right'];const low=v.map((x,i)=>tyrePressureState(x)==='low'?labels[i]:null).filter(Boolean);return {title:low.join(' / ')+' tyre pressure low',code:'Pressure deviation',causes:['Leak or puncture','Temperature or inflation change','Pressure sensor bias'],impact:'Underinflation may increase tyre wear and affect handling.',next:'Confirm cold pressures against the door placard with a reliable gauge; inspect for leaks.'}});
 evaluate('electrical','electrical','Supply and network voltage',[p('electrical','supply'),p('electrical','networkVoltage')],(a,b)=>Math.abs(a-b)>1,(a,b)=>'Supply '+a+' V · network '+b+' V.',{title:'Voltage supply disagreement',code:'Supply comparison',causes:['Voltage drop across connections','Grounding issue','Measurement reference discrepancy'],impact:'ECU communication and operation may become unreliable.',next:'Confirm using appropriate supply and ground voltage-drop tests.'});
 if(has('hybrid','temp1'))evaluate('hybrid','battery','Pack temperature spread',['temp1','temp2','temp3'].map(k=>p('hybrid',k)),(...v)=>Math.max(...v)-Math.min(...v)>10,(...v)=>'Temperature spread '+round(Math.max(...v)-Math.min(...v),1)+' °C.',{title:'Battery temperature imbalance',code:'Thermal deviation',causes:['Airflow or cooling restriction','Uneven load or local resistance','Temperature sensor error'],impact:'Battery power may be limited; thermal stress can accelerate degradation.',next:'Arrange qualified battery cooling and temperature-sensor checks.'});
 if(has('hybrid','block1'))evaluate('hybrid','battery','Battery block voltage balance',Array.from({length:14},(_,i)=>p('hybrid','block'+(i+1))),(...v)=>Math.max(...v)-Math.min(...v)>.8,(...v)=>'Block '+(v.indexOf(Math.min(...v))+1)+': '+Math.min(...v).toFixed(2)+' V · highest '+Math.max(...v).toFixed(2)+' V · spread '+round(Math.max(...v)-Math.min(...v))+' V.',(...v)=>({title:'Block '+(v.indexOf(Math.min(...v))+1)+' voltage sag',code:'Block imbalance',causes:['Reduced capacity or increased internal resistance','Connection resistance','Temperature or measurement differences'],impact:'The weakest block can limit pack power and usable energy.',next:'Repeat under comparable current and temperature. A block result does not identify a failed individual cell.'}));
 evaluate('history','mileage','Independent mileage comparison',[p('history','cluster'),p('history','engine')],(a,b)=>Math.abs(a-b)>1000,(a,b)=>'Cluster '+a.toLocaleString('en-GB')+' km · independent counter '+b.toLocaleString('en-GB')+' km · difference '+Math.abs(a-b).toLocaleString('en-GB')+' km.',{title:'Mileage records disagree',code:'Integrity review',causes:['Possible odometer rollback or prior repair','Module replacement with different stored history','Different counter definition or unit conversion'],impact:'Displayed mileage may not represent the vehicle usage history. Disagreement is not proof of fraud.',next:'Review counter definitions, ECU replacements, dated service and inspection records before purchase.'});
 const groups=Object.entries(categories).map(([group,description])=>{
  const defs=registry.filter(d=>d.group===group), groupChecks=checks.filter(c=>c.group===group), groupFindings=findings.filter(f=>f.group===group);
  const rows=defs.map(d=>{const r=map.get(d.id), related=groupChecks.filter(c=>c.signals.includes(d.id));const available=r?.quality==='valid';return {id:d.id,label:d.label,ecu:r?.ecu||d.ecu,unit:d.unit,kind:d.kind,value:available?r.value:null,quality:r?.quality||d.availability,checked:available&&related.some(c=>c.outcome!=='insufficient'),flag:available&&related.some(c=>c.outcome==='attention'),reason:r?.reason||'',readingSource:r?.source||null};});
  const valid=rows.filter(r=>r.value!==null).length, passed=groupChecks.filter(c=>c.outcome==='passed').length, incomplete=groupChecks.filter(c=>c.outcome==='insufficient').length;
  const applicable=group==='hybrid'?defs.some(d=>d.key==='packVoltage'&&d.availability!=='Not applicable'):defs.some(d=>d.availability!=='Not applicable');
  const status=groupFindings.length?'attention':!applicable?'na':!valid?'unavailable':incomplete?'incomplete':passed?'passed':'data';
  return {id:group,...description,status,valid,total:rows.length,passed,incomplete,rows,checks:groupChecks,findings:groupFindings};
 });
 return {source:trace.source,sessionId:trace.sessionId,time:frame?.time,frames:trace.frames.length,trace,groups,findings,valid:groups.reduce((a,g)=>a+g.valid,0),total:registry.length};
}
const api={capture,analyze,scanRegistry,categories,tyrePressureState};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AutoInspect=api;
})(typeof globalThis!=='undefined'?globalThis:this);
