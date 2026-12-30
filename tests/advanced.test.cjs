const A=require('../dist/advanced.js'),O=require('../dist/obd.js'),assert=require('node:assert/strict');
(async()=>{
const log=[],sent=[];
await A.identify(async cmd=>{sent.push(cmd);return ({'22F190':'7E8 03 7F 22 31','22F187':'7E8 06 62 F1 87 41 42 43','22F189':'7E8 03 7F 22 33'})[cmd]||'OK'},e=>log.push(e),O.frames);
assert.deepEqual(sent,['ATSH7E0','22F190','22F187','22F189','ATSH7DF']);
assert.equal(log[1].rows[0].value,'ABC');assert.equal(log[2].errors[0],'Access denied');
const v=A.parse('date,tool\nMarker,TIME,IDE001,TIME,IDE002\n, , , , '.replace(', , , , ', ',TIME,Speed,TIME,Pressure')+'\n,STAMP,rpm,STAMP,bar\n,0,1050,0.1,2.3\n,1,1120,1.1,');
assert.equal(v.signals[1].time,3);assert.deepEqual(v.signals[1].values,[2.3,null]);assert.equal(v.signals[0].max,1120);
assert.equal(A.parse('Time;Voltage\n1;2,45').signals[0].min,2.45);assert.throws(()=>A.parse('bad'));
console.log('PASS: UDS reply, rejection, restore header, VCDS, decimal comma, gaps')
})()
const regular=A.parse('Marker,TIME,IDE00021\n,STAMP,Engine speed\n,, /min\n,0.1,810');
assert.equal(regular.signals[0].time,1);
for(const name of ['advanced','log-ui','obd','obd-ui'])assert.ok(require('fs').readFileSync(__dirname+'/../dist/obd.html','utf8').includes('src="'+name+'.js"'));
