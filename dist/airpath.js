'use strict';
// Only decoded, same-controller observations enter this screen.
function airpath(events,samples){
 const groups=new Map();
 for(const e of [...events,...samples]){
  if(!['010C','0110','012C','012D'].includes(e.cmd))continue;
  for(const r of e.rows){
   if(r.kind!=='decoded'||r.ecu==='Unattributed')continue;
   if(!groups.has(r.ecu))groups.set(r.ecu,new Map());
   const cycles=groups.get(r.ecu);
   if(!cycles.has(e.cycle))cycles.set(e.cycle,{cycle:e.cycle});
   const point=cycles.get(e.cycle);
   point[e.cmd]=e.cmd in point?NaN:parseFloat(r.value);
  }
 }
 const reports=[];
 for(const [ecu,cycles] of groups){
  const points=[...cycles.values()].filter(p=>[p['010C'],p['0110'],p['012C'],p['012D']].every(Number.isFinite));
  if(!points.length)continue;
  const baseline=points[0];
  let streak=0,peak=0,prev=-1;
  for(const p of points){
   const comparable=baseline.cycle===0&&Math.abs(baseline['012D'])<10&&baseline['012C']>=15&&baseline['0110']>0&&baseline['010C']>0&&
    p['012C']>=baseline['012C']&&Math.abs(p['010C']-baseline['010C'])<=100;
   const signal=comparable&&p['012D']<=-30&&p['0110']>=baseline['0110']*1.05;
   streak=signal?(p.cycle===prev+1?streak+1:1):0;
   prev=p.cycle;peak=Math.max(peak,streak);
  }
  reports.push({ecu,points,peak,flagged:peak>=3});
 }
 return reports;
}
if(typeof module!=='undefined')module.exports=airpath;
