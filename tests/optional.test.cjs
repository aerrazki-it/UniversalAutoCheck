'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path='../dist/plugins/obdb/import.js';
if(require('node:fs').existsSync(require('node:path').join(__dirname,path))){
 test('optional OBDb adapter handles a subset and stored records survive removal',()=>{
  const C=require('../dist/catalog.js');
  require(path)(C);
  const cmd={hdr:'7E0',rax:'7E8',cmd:{'22':'1234'},signals:[
   {id:'TEST',name:'Example',fmt:{bix:4,len:8,mul:2,div:4,add:-1}},
   {id:'MAP',name:'Enum',fmt:{len:4,map:{}}}
  ]};
  const pack=C.prepare('obdb',{commands:[cmd,{...cmd,filter:{from:2020}},{...cmd,cmd:{'2E':'1234'}}]},'test','revision');
  assert.equal(pack.rules.length,1);assert.equal(pack.skipped,5);
  C.providers.delete('obdb');
  assert.throws(()=>C.prepare('obdb',{},'test','rev'));
  const saved=JSON.parse(JSON.stringify(pack));
  assert.equal(C.decode(saved.rules[0],[0x0a,0xb0]),84.5);
  assert.match(saved.credit,/CC BY-SA/);
 });
}
if(require('node:fs').existsSync(require('node:path').join(__dirname,path))){
 test('enum and signed fields decode independently of the plugin',()=>{
  const C=require('../dist/catalog.js');
  require(path)(C);
  const commands=[{hdr:'700',rax:'708',cmd:{'22':'0103'},signals:[
   {id:'u',name:'Unit',description:'Distance unit',fmt:{len:8,map:{1:{description:'Kilometres'},2:{value:'MI'}}}},
   {id:'s',name:'Offset',fmt:{len:8,bix:8,sign:true,div:2}}
  ]}];
  const {rules}=C.prepare('obdb',{commands},'test','rev');
  C.providers.delete('obdb');
  assert.equal(rules[0].description,'Distance unit');
  assert.equal(C.decode(rules[0],[1]),'Kilometres');
  assert.equal(C.decode(rules[0],[3]),null);
  assert.equal(C.decode(rules[1],[0,254]),-1);
 });
}
