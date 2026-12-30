const assert=require('node:assert/strict'),o=require('../dist/obd.js');
(async()=>{
const log=[],requests=[];
const replies={
 '0100':'7E8 06 41 00 00 10 00 01\r7E9 06 41 00 00 08 00 00',
 '010C':'7E8 04 41 0C 1A F8 00 00 00','010D':'7E9 03 41 0D 28',
 '0120':'7E8 06 41 20 00 00 00 00',
 '03':'7E8 04 43 01 01 23','07':'7E8 02 47 00','0A':'NO DATA',
 '0900':'7E8 06 49 00 40 00 00 00',
 '0902':'7E8 10 14 49 02 01 31 32 33\r7E8 21 34 35 36 37 38 39 30\r7E8 22 31 32 33 34 35 36 37',
 '020000':'7E8 07 42 00 00 08 00 00 00','020500':'7E8 04 42 05 00 64',
 '0600':'18 DA F1 10 06 46 00 80 00 00 00','0601':'18 DA F1 10 04 46 01 02 03'};
await o.scan(async c=>{requests.push(c);return replies[c]||'NO DATA'},e=>log.push(e));
assert.deepEqual(requests,Object.keys(replies).sort((a,b)=>requests.indexOf(a)-requests.indexOf(b)));
const v=c=>log.find(e=>e.cmd===c).rows[0].value;
assert.equal(v('010C'),'1726 rpm');assert.equal(v('010D'),'40 km/h');assert.equal(v('03'),'P0123');assert.equal(v('0902'),'12345678901234567');assert.equal(v('020500'),'60 °C');assert.equal(v('0601'),'02 03');
assert.equal(o.frames(replies['0902'].replace('21 ','23 ')).out.length,0);
assert.equal(o.frames('7E8 06 41 00 00').out.length,0);
assert.equal(o.decode('01','0C',[1]),null);
await assert.rejects(o.scan(async()=> 'NO DATA',()=>{}),/No valid/);
console.log('PASS: bitmap discovery, multiple ECUs, CAN 11/29, VIN, freeze frame, DTCs, raw monitors, malformed and missing data')
})()
