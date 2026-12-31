const test=require('node:test'),assert=require('node:assert/strict');
const labels=require('../dist/labels.js'),obd=require('../dist/obd.js');
test('labels cover measurements, snapshot requests, support masks and failed replies',()=>{
 const title=cmd=>labels.title(cmd,obd.signal);
 assert.match(title('010C'),/Engine speed/);
 assert.match(title('020500'),/snapshot.*coolant/);
 assert.match(title('221002'),/voltage/);
 assert.match(title('0100'),/Available/);
 assert.match(title('015E'),/fuel rate/);
 assert.match(title('0902'),/VIN/);
 assert.match(labels.mask([128,0,0,1]),/^2 supported/);
 assert.match(labels.controller('7E8',false),/^Controller 7E8$/);
 assert.match(labels.controller('7E8',true),/Virtual engine/);
});
test('trouble codes retain individual meanings and proprietary codes stay uncertain',()=>{
 assert.match(labels.value('P0123, P0401'),/P0123.*signal too high.*P0401.*EGR/);
 assert.match(labels.value('P1234'),/documentation/);
 assert.equal(labels.value('0 returned'),'No codes returned');
 assert.equal(labels.value('TESTCAR0000000001'),'TESTCAR0000000001');
});
