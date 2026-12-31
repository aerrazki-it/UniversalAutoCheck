'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Learn=require('../dist/learn.js');
test('each lesson links to known components and has a safe fallback',()=>{
 for(const code of ['010C','010D','0105','0101','0100','012C','012D','020500','221002','220103','P0123','P0401','U0100','P1999','07','03','1902FF']){
  const lesson=Learn.lesson(code);
  assert.ok(lesson.text.length);
  for(const part of lesson.parts)assert.ok(Learn.parts[part]);
 }
 assert.match(Learn.lesson('020500').text,/past fault/);
 assert.match(Learn.lesson('P1999').text,/service information/);
});
test('voltage divider and position examples',()=>{
 assert.equal(Learn.voltage('ntc',2500),2.5);
 assert.ok(Learn.voltage('ntc',100)<0.2);
 assert.equal(Learn.voltage('position',75),3.75);
});
test('only selected pack, exact ECU and exact request can match',()=>{
 const rule={ecu:'708',cmd:'220103'},pack={rules:[rule,{...rule,ecu:'7E8'},{...rule,cmd:'221002'}]};
 assert.deepEqual(Learn.matches(pack,rule.cmd,rule),[rule]);
 assert.deepEqual(Learn.matches(null,rule.cmd,rule),[]);
 assert.deepEqual(Learn.matches(pack,rule.cmd,{ecu:'Unattributed'}),[]);
});
