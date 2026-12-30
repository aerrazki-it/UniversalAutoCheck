const assert=require('node:assert/strict'),A=require('../dist/sensor-registry'),R=require('../dist/acquisition');
assert.equal(A.definitions.length,new Set(A.definitions.map(d=>d.id)).size);
const types=[{type:'Diesel',modules:0,odo:124800},{type:'Hybrid',modules:14,odo:182400},{type:'Hybrid',modules:0,odo:68700},{type:'Hybrid',modules:0,odo:76500}];
const defs=Object.fromEntries(A.definitions.map(d=>[d.id,[d.ecu,d.label,d.unit,d.min,d.max]]));
for (const [i,p] of types.entries()){
 let id='test-'+i,s=new R.ReadingSession('simulation',id,300,defs);
 const registry=A.registry(p);const n=registry.filter(d=>d.availability==='Simulated').length;
 for(let load of [0,25,50,100]){const f={source:'simulation',fixture:id,tick:load+1,time:new Date().toISOString(),records:A.sample(p,load+1,load,'baseline')};const entry=s.ingest(f);assert.equal(entry.readings.length,n);assert.ok(entry.readings.every(r=>r.quality==='valid'));assert.ok(entry.readings.every(r=>r.source==='simulation'&&r.fixture===id));}
 assert.equal(s.frames.at(-1).observation['vehicle.history.cluster'],p.odo);const m=s.ingest({source:'simulation',fixture:id,tick:102,time:new Date().toISOString(),records:A.sample(p,102,35,'baseline','vehicle.engine.rpm')});assert.equal(m.readings.find(r=>r.id==='vehicle.engine.rpm').quality,'missing');assert.equal(s.rejected,1);
 console.log(p.type,p.odo,n+' simulated readings',registry.length-n+' unconfigured/not applicable');
}
assert.ok(A.sample(types[0],1,55,'egr').find(r=>r.id==='vehicle.emissions.egrActual').value<A.sample(types[0],1,55,'baseline').find(r=>r.id==='vehicle.emissions.egrActual').value);
assert.ok(A.sample(types[1],1,55,'battery').find(r=>r.id==='vehicle.hybrid.block8').value<A.sample(types[1],1,55,'baseline').find(r=>r.id==='vehicle.hybrid.block8').value);
console.log('PASS: '+A.definitions.length+' unique signal definitions, 4 fixtures, 4 load conditions, provenance, missing-data and fault checks.');
