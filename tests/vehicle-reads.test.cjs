const test=require('node:test'),assert=require('node:assert/strict');
const {frames}=require('../dist/obd.js');
const reads=require('../dist/vehicle-reads.js');
test('lab request policy is closed on hardware and accepts only the fixture commands',()=>{
 for(const c of ['ATSH700','220103','221002','ATSH7DF']){
  assert.equal(reads.permitted(true,'6',true,c),true);
  assert.equal(reads.permitted(false,'6',true,c),false);
  assert.equal(reads.permitted(true,'6',false,c),false);
  assert.equal(reads.permitted(true,'7',true,c),false);
 }
 for(const c of ['22FFFF','2E0103','04'])assert.equal(reads.permitted(true,'6',true,c),false);
});
test('strict lab routing, units, reply length, denial and restoration',async()=>{
 const reply='708 07 62 01 03 01 00 00 0F';
 assert.equal(frames(reply).out.length,0);
 assert.equal(reads.extract('220103',reply,frames).value,'15 km');
 for(const bad of [reply.replace('708','7E8'),reply.replace('03 01','03 03'),reply.replace('03 01','02 01'),reply.slice(0,-3),reply+'\r'+reply])
  assert.throws(()=>reads.extract('220103',bad,frames));
 const log=[],sent=[];
 await reads.run(async cmd=>{sent.push(cmd);return cmd.startsWith('AT')?'OK':'708 03 7F 22 31'},e=>log.push(e),frames);
 assert.deepEqual(sent,['ATSH700','220103','ATSH7DF']);
 assert.equal(log[0].rows.length,0);assert.match(log[0].errors[0],/rejected/);
});
