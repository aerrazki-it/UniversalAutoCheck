/* Acquisition boundary. No actual vehicle transport is implemented.
   Inputs are adapter records; normalized samples carry provenance, units and validation.
   This module does not know simulator fault labels or diagnostic conclusions. */
(function(root){
'use strict';
const schema={
 command:['Engine ECU','EGR commanded position','%',0,100],
 position:['Engine ECU','EGR feedback position','%',0,100],
 fresh:['Engine ECU','Fresh-air mass','mg/stroke',0,2000],
 expectedFresh:['Reference model','Expected fresh-air mass','mg/stroke',0,2000],
 boost:['Engine ECU','Manifold pressure','kPa',0,350],
 boostTarget:['Engine ECU','Manifold pressure request','kPa',0,350],
 rpm:['Engine ECU','Engine speed','rpm',0,6500],
 load:['Engine ECU','Engine load','%',0,100],
 positionV:['Engine ECU','Position feedback voltage','V',0,5.5],
 circuitReference:['Engine ECU','Sensor reference','V',0,5.5],
 current:['Battery ECU','Pack current','A',-200,200],
 voltage:['Battery ECU','Pack voltage','V',0,400],
 temp:['Environment','Ambient temperature','°C',-40,70]
};
const def=id=>schema[id]||(/^block\.\d+\.voltage$/.test(id)?['Battery ECU','Block '+id.split('.')[1]+' voltage','V',0,20]:/^block\.\d+\.temp$/.test(id)?['Synthetic temperature map','Block '+id.split('.')[1]+' temperature','°C',-40,100]:null);
function records(sample){
 const raw=(id,value)=>({id,value,unit:def(id)?.[2],raw:String(value)});
 const arr=Object.keys(schema).filter(k=>Object.prototype.hasOwnProperty.call(sample,k)).map(k=>raw(k,sample[k]));
 if(sample.blocks)sample.blocks.forEach(b=>{arr.push(raw('block.'+b.id+'.voltage',b.v),raw('block.'+b.id+'.temp',b.temp))});
 return arr;
}
function normalize(frame,session){
 const seen=new Set();return frame.records.map(r=>{
 const d=session.signalDefinitions?.[r.id]||def(r.id);let quality='valid',reason='';
 if(!d){quality='invalid';reason='Unknown signal definition'}else if(seen.has(r.id)){quality='invalid';reason='Duplicate signal in frame'}else if(r.unit!==d[2]){quality='invalid';reason='Unexpected engineering unit'}else if(typeof r.value!=='number'||!Number.isFinite(r.value)){quality='missing';reason='No finite reading'}else if(r.value<d[3]||r.value>d[4]){quality='invalid';reason='Outside demonstration plausibility range'}
 seen.add(r.id);
 return {id:r.id,label:d?.[1]||r.id,ecu:d?.[0]||'Unknown',unit:r.unit,value:quality==='valid'?r.value:null,raw:r.raw??String(r.value),quality,reason,time:frame.time,tick:frame.tick,sessionId:session.id,source:session.source,fixture:session.fixture};
 });
}
function decode(readings){
 const result={},blocks={};for(const r of readings){if(r.quality!=='valid')continue;const m=/^block\.(\d+)\.(voltage|temp)$/.exec(r.id);if(m){const b=blocks[m[1]]||(blocks[m[1]]={id:+m[1]});b[m[2]==='voltage'?'v':'temp']=r.value}else result[r.id]=r.value}
 if(Object.keys(blocks).length)result.blocks=Object.values(blocks).sort((a,b)=>a.id-b.id);
 result.time=readings[0]?.tick??0;
 return result;
}
class ReadingSession{
 constructor(source,fixture,maxFrames=300,signalDefinitions=null){this.signalDefinitions=signalDefinitions;this.id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);this.source=source;this.fixture=fixture;this.frames=[];this.maxFrames=maxFrames;this.started=new Date().toISOString();this.rejected=0}
 ingest(frame){if(frame.source!==this.source||frame.fixture!==this.fixture)throw Error('Source or fixture mismatch: start a separate session');if(!Number.isFinite(frame.tick)||typeof frame.time!=='string'||!Number.isFinite(Date.parse(frame.time)))throw Error('Invalid timestamp');if(this.frames.length&&frame.tick<=this.frames.at(-1).tick)throw Error('Out-of-order or duplicate frame');const readings=normalize(frame,this);this.rejected+=readings.filter(x=>x.quality!=='valid').length;const entry={tick:frame.tick,time:frame.time,readings,observation:decode(readings)};this.frames.push(entry);if(this.frames.length>this.maxFrames)this.frames.shift();return entry}
 export(){return {version:1,source:this.source,fixture:this.fixture,sessionId:this.id,started:this.started,frames:this.frames.map(({tick,time,readings})=>({tick,time,readings}))}}
}
const frame=(sample,fixture,tick)=>({source:'simulation',fixture,tick,time:new Date().toISOString(),records:records(sample)});
const api={schema,records,normalize,decode,ReadingSession,frame};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AutoRead=api;
})(typeof globalThis!=='undefined'?globalThis:this);
