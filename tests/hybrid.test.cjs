const assert=require('node:assert/strict'),A=require('../dist/advanced'),H=require('../dist/hybrid');
const load=t=>H.inspect(A.parse(t));
const p=load(require('fs').readFileSync(__dirname+'/../dist/example.csv','utf8'));
assert.equal(p.complete,4);assert.equal(p.peak.index,2);assert.equal(p.peak.spread,.42);assert.equal(p.peak.current,30);
assert.equal(p.sample(3).spread,null);assert.deepEqual(p.peak.temps,[25,26]);
assert.throws(()=>load('Block 1 (V),Block 01 (V)\n12,12'));
assert.equal(load('Block 1 (V),Block 2 (V)\n12,').peak,null);
assert.equal(load('Block 1 (V),Block 2 (V)\n12,0').peak,null);
assert.equal(load('Block 1 (mV),Block 2 (mV)\n12,13'),null);
