'use strict';
const HybridReview=(()=>{
 function inspect(log){
  if(log.vcds)return null;
  const channels={block:[],temp:[],current:[],soc:[]};
  const patterns={
   block:/^(?:hybrid |hv )?(?:battery )?block(?: voltage)?\s*#?0*(\d+)(?: voltage)?\s*\(v\)$/i,
   temp:/^(?:hv )?battery temp(?:erature)?\s*#?0*(\d+)\s*\(°?c\)$/i,
   current:/^(?:hv )?battery current\s*\(a\)$/i,soc:/^(?:battery )?(?:soc|state of charge)\s*\(%\)$/i};
  const header=log.head||log.signals.map(s=>s.label);
  header.forEach((h,i)=>{
   for(const [key,re] of Object.entries(patterns)){
    const m=h.match(re);if(!m)continue;
    const id=Number(m[1]||1);
    if(!Number.isSafeInteger(id)||!id||channels[key].some(s=>s.id===id))throw Error('Ambiguous '+key+' channel. Check numbering and duplicate headings.');
    channels[key].push({id,i,label:h,values:log.signals.find(s=>s.i===i)?.values||Array(log.rows.length).fill(null)})
   }
  });
  const {block,temp,current,soc}=channels;
  if(!block.length)return null;
  if(log.rows.some(r=>r.length!==header.length))throw Error('Unequal column counts. Check CSV separators.');
  block.sort((a,b)=>a.id-b.id);
  let peak=null,complete=0;
  function sample(index){
   const volts=block.map(b=>b.values[index]),available=volts.filter(v=>Number.isFinite(v)&&v>0);
   const comparable=available.length===block.length&&block.length>=2;
   const low=comparable?Math.min(...available):null,high=comparable?Math.max(...available):null;
   const pct=soc[0]?.values[index];
   return {index,volts,low,high,spread:comparable?+(high-low).toFixed(4):null,current:current[0]?.values[index]??null,soc:pct>=0&&pct<=100?pct:null,temps:temp.map(t=>t.values[index])}
  }
  log.rows.forEach((_,i)=>{const row=sample(i);if(row.spread===null)return;complete++;if(!peak||row.spread>peak.spread)peak=row});
  return {block,temp,complete,peak,sample}
 }
 return {inspect}
})();
if(typeof module!=='undefined')module.exports=HybridReview;
