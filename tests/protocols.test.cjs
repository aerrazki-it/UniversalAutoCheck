const test=require('node:test'),assert=require('node:assert/strict');
const {decode,capabilities}=require('../backend/protocols.cjs');
const obd=require('../dist/obd.js');
const server=require('../server.cjs');
const fs=require('node:fs');
test('local HTTP API decodes every workbench example, rejects invalid origins, inputs and unsupported protocols',async t=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const root='http://127.0.0.1:'+server.address().port;
 const post=(body,origin=root)=>fetch(root+'/api/decode',{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify(body)});
 const list=await (await fetch(root+'/api/protocols')).json();
 assert.deepEqual(list.offline,capabilities.offline);
 for(const name of ['protocols.html','protocols.js','obd.html'])assert.equal((await fetch(root+'/'+name)).status,200);
 const examples=require('node:vm').runInNewContext(fs.readFileSync(__dirname+'/../dist/protocols.js','utf8').split('function show()')[0]+'; examples');
 for(const protocol of list.offline){
  const reply=await post({protocol,...examples[protocol]});
  assert.equal(reply.status,200,protocol);
  const parsed=await reply.json();
  if(protocol==='obd')assert.equal(parsed.decoded[1],'1726 rpm');
  if(protocol==='doip')assert.equal(parsed.response.text,'ABC');
  if(protocol==='j1939')assert.equal(parsed.pgn,61444);
 }
 assert.equal((await post({protocol:'__proto__'})).status,400);
 assert.equal((await post({protocol:'lin'},'https://example.com')).status,403);
 assert.equal((await post({protocol:'uds',data:'a'.repeat(270000)})).status,413);
});
test('legacy profiles use no CAN configuration, aggregate responses and decode paired DTC bytes',async()=>{
 for(const profile of ['1','2','3','4','5']){
  assert.ok(!obd.setup(profile).includes('ATCAF1'));
  const events=[];
  const replies={'0100':'BUS INIT: OK\r41 00 00 10 00 00','010C':'41 0C 1A F8','03':'43 01 23 00 00 00 00'};
  await obd.scan(async cmd=>replies[cmd]||'NO DATA',e=>events.push(e),{profile});
  assert.equal(events[1].rows[0].ecu,'Unattributed');
  assert.equal(events[1].rows[0].value,'1726 rpm');
  assert.equal(events[2].rows[0].value,'P0123');
  assert.ok(!events.some(e=>['06','09','0A'].includes(e.mode)));
 }
 assert.throws(()=>obd.setup('0'));
});
test('CAN FD segmentation, interleaving, invalid lengths, bad sequence and checksums',()=>{
 const iso=frames=>decode({protocol:'iso-tp',fd:true,frames:frames.map(data=>({id:1,data}))});
 assert.equal(iso(['00 09 62 F1 87 41 42 43 44 45 46 00']).data,'62F187414243444546');
 assert.equal(iso(['10 0D 01 02 03 04 05 06 07 08 09 0A','21 0B 0C 0D']).data,'0102030405060708090A0B0C0D');
 assert.throws(()=>iso(['10 0D 01 02 03 04 05 06 07 08 09 0A','22 0B 0C 0D']));
 assert.throws(()=>decode({protocol:'iso-tp',frames:[{id:1,data:'10 09 62 F1 87 41 42 43'},{id:2,data:'21 44 45 46'}]}));
 assert.throws(()=>decode({protocol:'lin',data:'80 01 02 00',checksum:'enhanced'}));
 for(const protocol of ['can','can-fd','doip','someip'])assert.throws(()=>decode({protocol,id:123,data:'00'.repeat(9)}));
 assert.throws(()=>decode({protocol:'uds',data:'62F'}));
});
