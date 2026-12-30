const test=require('node:test'),assert=require('node:assert/strict');
const O=require('../dist/obd'),A=require('../dist/advanced');
test('coverage isolates a silent responder and keeps missing samples',async()=>{
 const events=[],samples=[],requests=[];
 await O.scan(async cmd=>{
  requests.push(cmd);
  if(cmd==='0100')return '7E8 06 41 00 00 10 00 00\r7E9 06 41 00 00 10 00 00';
  if(cmd==='010C')return '7E8 04 41 0C 0F A0';
  return 'NO DATA';
 },e=>events.push(e),{cycles:2,onSample:e=>samples.push(e)});
 assert.deepEqual(O.coverage(events)['7E9'].missing,['010C']);
 assert.deepEqual(O.coverage(events)['7E8'].missing,[]);
 assert.deepEqual(samples.map(x=>x.cycle),[1,2]);
 assert.equal(samples[0].rows[0].value,'1000 rpm');
 assert.match(samples[1].errors[0],/7E9/);
 assert.deepEqual(requests.slice(-2),['010C','010C']);
});
test('readiness, wideband, torque, trigger and calibration data',()=>{
 assert.match(O.decode('01','01',[130,8,128,128])[1],/Incomplete: EGR/);
 assert.match(O.decode('01','01',[0,0,1,0])[1],/Complete: Catalyst/);
 assert.equal(O.decode('01','34',[128,0,128,0])[1],'λ 1 · 0 mA');
 assert.equal(O.decode('01','62',[100])[1],'-25 %');
 assert.equal(O.decode('02','02',[1,35])[1],'P0123');
 assert.equal(O.decode('09','06',[2,0,1,2,3,4,5,6,7])[1],'00010203 · 04050607');
 assert.equal(O.decode('09','06',[2,1,2,3,4]),null);
 assert.equal(O.decode('09','04',[1,...Buffer.from('TEST'.padEnd(16))])[1],'TEST');
 assert.match(O.decode('06','01',[2,3,0,4,0,0,0,7])[1],/0004/);
 assert.equal(O.decode('06','01',[2,3]),null);
});
test('UDS status is masked, strict and never sent after denial',async()=>{
 const result=A.faultStatus([89,2,12,1,2,3,13]);
 assert.equal(result[0].value,'pending · confirmed');
 assert.equal(A.faultStatus([89,2,255,0]),null);
 assert.equal(A.faultStatus([89,2,0]),null);
 for(const deny of [true,false]){
  const sent=[],events=[];
  await A.identify(async cmd=>{
   sent.push(cmd);
   if(cmd.startsWith('AT'))return 'OK';
   if(deny)return '7E8 03 7F 22 33';
   if(cmd==='1902FF')return '7E8 07 59 02 FF 12 34 56 08';
   return '7E8 03 7F 22 31';
  },e=>events.push(e),O.frames,true);
  assert.equal(sent.includes('1902FF'),!deny);
  assert.equal(sent.at(-1),'ATSH7DF');
  if(!deny)assert.equal(events.at(-1).rows[0].value,'confirmed');
 }
});
