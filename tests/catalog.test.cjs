'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../dist/catalog.js'),example=require('../dist/example-rpm.json');
const load=(provider,doc,vehicle='bench')=>C.prepare(provider,doc,vehicle,'test revision');
const recording={source:'simulation',events:[
 {cmd:'010C',cycle:0,errors:[],rows:[{ecu:'7E8',data:[26,248],kind:'decoded'}]},
 {cmd:'0902',errors:[],rows:[{ecu:'7E8',data:[1],kind:'decoded',value:'private'}]}
],samples:[]};
test('manual, in-house and recorded imports stay independent of plugins',()=>{
 assert.deepEqual([...C.providers.keys()],['manual','internal','capture']);
 const internal=load('internal',example),capture=load('capture',recording);
 assert.equal(internal.confidence,'Fixture checked');
 assert.equal(load('manual',example).confidence,'Unverified');
 assert.equal(capture.skipped,1);assert.ok(!JSON.stringify(capture).includes('private'));
 assert.equal(C.compare(internal,[capture])[0].matches[0].value,1726);
 assert.equal(C.compare(internal,[load('capture',recording,'other')])[0].matches.length,0);
 assert.equal(C.decode(internal.rules[0],[26]),null);
 assert.throws(()=>load('internal',{...example,tests:[{...example.tests[0],expected:5}]}));
 for(const patch of [{cmd:'2EF190'},{div:0},{bits:80},{sign:true},{cmd:'22F190'}])
  assert.throws(()=>load('manual',{version:1,definitions:[{...example.definitions[0],...patch}]}));
});
test('offline library and plugin discovery are served',async t=>{
 const server=require('../server.cjs');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.address().port;
 const list=await (await fetch(origin+'/api/importers')).json();
 for(const path of ['/catalog.html','/catalog-ui.js','/catalog.js','/example-rpm.json',...list.map(n=>'/plugins/'+n+'/import.js')])
  assert.equal((await fetch(origin+path)).status,200);
});
