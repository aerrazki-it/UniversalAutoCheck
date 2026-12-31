'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const scanner=require('../backend/scanner.cjs');
const Report=require('../dist/report.js');
test('profile boundaries and fault summaries',()=>{
 assert.equal(scanner.options({vehicle:'tiguan'},'fault').vehicleReads,false);
 assert.throws(()=>scanner.options({vehicle:'tiguan',vehicleReads:true},'normal'));
 for(const input of [{vehicle:'__proto__'},{cycles:100},{scenario:'custom'},{command:'04'},{uds:'true'}])
  assert.throws(()=>scanner.options(input,'normal'));
 const event={cmd:'07',rows:[{kind:'decoded',ecu:'7E8',value:'P0401, P0123'}],errors:[]};
 const report=Report.summarize([event,event,{cmd:'010C',rows:[],errors:['timeout']}]);
 assert.equal(report.faults.length,2);
 assert.equal(report.faults[0].status,'Pending');
 assert.match(report.faults[0].explanation,/EGR/);
 assert.equal(report.issues.length,1);
});
test('one entry point and versioned local API without a simulator',async t=>{
 const server=require('../server.cjs');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port;
 const get=path=>fetch(base+path);
 const post=(path,data,origin=base)=>fetch(base+'/api/v1/'+path,{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify(data)});
 const home=await (await get('/')).text();
 for(const path of ['/index.html','/obd.html','/usb.html'])assert.equal(await (await get(path)).text(),home);
 assert.ok(!home.includes('data-simulator="true"'));
 assert.equal((await (await get('/api/v1/capabilities')).json()).simulation,false);
 assert.equal((await post('scans',{})).status,409);
 assert.equal((await post('explain',{code:'P0123'},'https://example.org')).status,403);
 assert.equal((await post('explain',{code:'bad'})).status,400);
 assert.match((await (await post('explain',{code:'P0123'})).json()).title,/Throttle/);
 assert.equal((await (await post('decode',{protocol:'obd',data:'41 0C 1A F8'})).json()).decoded[1],'1726 rpm');
});
