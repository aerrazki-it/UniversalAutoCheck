const assert=require('node:assert/strict'),Read=require('../dist/acquisition'),Lab=require('../dist/lab');
const expected=['','Restricted EGR actuation','Biased position feedback','Restricted EGR gas passage','Charge-air pressure loss'];
for(const [i,c] of Lab.engineCases.entries()){
 const session=new Read.ReadingSession('simulation','engine');let frames=[];
 for(let j=1;j<=8;j++)frames.push(session.ingest(Read.frame(Lab.engineSample({kind:c.kind,t:j}),'engine',j)).observation);
 let sweep=[20,35,50,65].map((sweep,j)=>session.ingest(Read.frame(Lab.engineSample({kind:c.kind,t:0,sweep,load:55,rpm:1700}),'engine',9+j)).observation);
 let result=Lab.engineEvidence({samples:frames,sweep});
 assert.equal(result.findings[0]?.name||'',expected[i],c.kind);
 assert.equal(session.frames[0].readings[0].source,'simulation');
 assert.equal(session.export().frames.length,12);
}
const session=new Read.ReadingSession('simulation','engine');
let f=Read.frame(Lab.engineSample({}),'engine',1);f.records[0].value=null;
assert.equal(session.ingest(f).readings[0].quality,'missing');
assert.equal(session.rejected,1);assert.throws(()=>session.ingest(f),/Out-of-order/);
assert.throws(()=>session.ingest({...f,source:'live',tick:2}),/mismatch/);
let bad=Read.frame(Lab.engineSample({}),'engine',2);bad.records[0].unit='wrong';
assert.equal(session.ingest(bad).readings[0].quality,'invalid');
for(const c of Lab.batteryCases){
 let observations=[Lab.batterySample({kind:c.kind,current:55,age:6})],loadPair=[Lab.batterySample({kind:c.kind,current:20,age:6}),Lab.batterySample({kind:c.kind,current:70,age:6})];
 const b=Lab.batteryEvidence(observations,loadPair,Lab.batteryHistory(c.kind));
 assert.equal(b.resistance.length,14);
 if(c.kind==='weak'){assert.equal(b.low,8);assert.ok(b.prediction.months>0);assert.equal(Lab.benchCells(c.kind,8).modules[1].cells[2].voltage,.19)}
 if(c.kind==='healthy')assert.equal(b.candidates.length,0);
 if(c.kind==='cooling')assert.ok(b.heat>5);
}
console.log('PASS: 5 engine cases, 4 battery scenarios, normalized readings, malformed/missing records, source isolation, sequence rejection, synthetic cell result and trend.');
