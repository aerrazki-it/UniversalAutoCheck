const assert=require('node:assert/strict');
const {launch,scenarios}=require('./bridge.cjs');
const OBD=require('../dist/obd.js'),Advanced=require('../dist/advanced.js');
const {decode}=require('../backend/protocols.cjs');
(async()=>{
 for(const scenario of scenarios){
  const {send,close}=launch(scenario),events=[],samples=[];
  try{
   for(const cmd of OBD.setup('6')){
    const answer=await send(cmd);
    if(cmd==='ATZ')assert.ok(answer.includes('UAC-SIM '+scenario));else assert.equal(answer,'OK')
   }
   const parse=(response,profile)=>decode({protocol:'elm',response,profile});
   await OBD.scan(send,e=>events.push(e),{parse,cycles:2,onSample:e=>samples.push(e)});
   await Advanced.identify(send,e=>events.push(e),OBD.frames,true);
   const event=cmd=>events.find(e=>e.cmd===cmd);
   assert.equal(event('010C').rows[0].value,'1726 rpm');
   assert.equal(event('0105').rows[0].value,'90 °C');
   assert.equal(samples.filter(e=>e.cmd==='010C').at(-1).rows[0].value,'1826 rpm');
   assert.equal(event('03').rows[0].value,scenario==='fault'?'P0123':'0 returned');
   assert.equal(OBD.coverage(events)['7E9'].missing.includes('010C'),scenario==='missing');
   if(scenario==='broken-vin')assert.ok(event('0902').errors.length&&!event('0902').rows.length);
   else {
    assert.equal(event('0902').rows[0].value,'TESTCAR0000000001');
    assert.ok(event('1902FF').rows.length)
   }
   console.log('PASS',scenario,events.length,'requests',samples.length,'samples');
  }finally{close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
