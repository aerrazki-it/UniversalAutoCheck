const assert=require('node:assert/strict');
const I=require('../dist/inspection.js');
const diesel={brand:'Volkswagen',name:'Tiguan',type:'Diesel',modules:0,odo:124800};
const hybrid={brand:'Toyota',name:'Prius',type:'Hybrid',modules:14,odo:182400};
function f(p,scenario){const active=k=>scenario===k||scenario==='mixed';return {odo:p.odo,ecuMileage:p.odo+(active('mileage')?38200:0),egrCommand:42,egrActual:active('egr')?17:41,tyres:[2.4,2.4,active('tpms')?1.75:2.4,2.4],blocks:p.modules?Array.from({length:14},(_,i)=>({id:i+1,v:active('battery')&&i===7?14.18:15.4})):[]}}
for(const profile of [diesel,hybrid,{...hybrid,name:'RAV4',modules:0},{...hybrid,name:'UX 250h',modules:0}]){
 for(const scenario of ['baseline','egr','mileage','tpms','battery','mixed']){
  const result=I.capture(profile,scenario,f(profile,scenario));
  assert.equal(result.groups.length,11);assert.equal(result.frames,6);assert.equal(result.source,'simulation');
  assert.equal(result.total,197);assert.equal(result.valid,result.trace.frames.at(-1).readings.filter(r=>r.quality==='valid').length);
  const keys=result.findings.map(x=>x.key);
  assert.equal(keys.includes('egr'),profile.type==='Diesel'&&['egr','mixed'].includes(scenario));
  assert.equal(keys.includes('battery'),profile.modules===14&&['battery','mixed'].includes(scenario));
  assert.equal(keys.includes('tpms'),['tpms','mixed'].includes(scenario));assert.equal(keys.includes('mileage'),['mileage','mixed'].includes(scenario));
  assert.equal(result.groups.find(g=>g.id==='safety').status,'data');
  assert.equal(result.groups.find(g=>g.id==='steering').status,'data');
  if(profile.type==='Diesel')assert.equal(result.groups.find(g=>g.id==='hybrid').status,'na');
  assert.ok(result.findings.every(x=>x.causes.length&&x.next&&x.evidence.every(v=>v.value!==null)));
  assert.equal(result.groups.flatMap(g=>g.rows).length,197);
 }
}
const r=I.capture(diesel,'mixed',f(diesel,'mixed'),{missing:['vehicle.emissions.egrActual','vehicle.history.engine']});
assert.equal(r.groups.find(g=>g.id==='emissions').status,'incomplete');
assert.equal(r.groups.find(g=>g.id==='history').status,'incomplete');
assert.ok(!r.findings.some(f=>f.key==='egr'||f.key==='mileage'));
assert.equal(r.findings.filter(f=>f.key==='tpms').length,1);
const reg=I.scanRegistry(diesel,f(diesel,'mixed')),missingTrace={source:'simulation',frames:[]};
const empty=I.analyze(reg,missingTrace);
assert.equal(empty.valid,0);assert.equal(empty.findings.length,0);
assert.equal(empty.groups.find(g=>g.id==='engine').status,'unavailable');
console.log('PASS: 4 profiles × 6 scenarios, all 11 categories, 197 signal rows, evidence/limitations, missing-data handling, trace provenance.');
const tyres=I.capture(diesel,'tpms',f(diesel,'tpms')).groups.find(g=>g.id==='tyres');
const tyreRows=['FL','FR','RL','RR'].map(k=>tyres.rows.find(r=>r.id==='vehicle.tyres.pressure'+k));
assert.deepEqual(tyreRows.map(r=>r.value),[2.4,2.4,1.75,2.4]);
assert.deepEqual(tyreRows.map(r=>I.tyrePressureState(r.value)),['within','within','low','within']);
const missed=I.capture(diesel,'tpms',f(diesel,'tpms'),{missing:['vehicle.tyres.pressureFR']}).groups.find(g=>g.id==='tyres');
assert.equal(I.tyrePressureState(missed.rows.find(r=>r.id==='vehicle.tyres.pressureFR').value),'unavailable');
assert.equal(I.tyrePressureState(2),'within');
assert.equal(I.tyrePressureState(0),'low');
console.log('PASS: four positions, individual low pressure, threshold and missing values.');
