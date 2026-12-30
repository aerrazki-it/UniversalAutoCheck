/* Synthetic vehicle experiments. These equations and thresholds are deliberately illustrative,
   not OEM data. The inference functions consume observations only, never scenario identifiers. */
(function(root){
'use strict';
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),round=(n,d=1)=>+n.toFixed(d);
const engineCases=[
 {name:'Reference engine',kind:'healthy'},
 {name:'Case A',kind:'actuator'},
 {name:'Case B',kind:'position'},
 {name:'Case C',kind:'restriction'},
 {name:'Case D',kind:'boost'}
];
const batteryCases=[{name:'Reference pack',kind:'healthy'},{name:'Case A',kind:'weak'},{name:'Case B',kind:'connection'},{name:'Case C',kind:'cooling'}];
const engineTruth={healthy:'No injected air-path fault',actuator:'Restricted EGR actuator travel',position:'Biased EGR position feedback',restriction:'Restricted EGR gas passage',boost:'Charge-air leak in synthetic intake'};
const batteryTruth={healthy:'No injected battery fault',weak:'Progressive resistance growth in block 8',connection:'Added connection resistance near block 8',cooling:'Reduced cooling in a pack temperature zone'};
function engineSample({kind='healthy',load=55,rpm=1800,t=0,sweep=null}){
 const wav=Math.sin(t*.61)*.65;const command=round(sweep??clamp(62-load*.45-(rpm-1500)*.006,5,65));
 const truePosition=kind==='actuator'?command*.43:command;
 const indicated=round(clamp(truePosition+(kind==='position'?-16:0)+wav,0,100));
 const boostTarget=round(103+load*.95+(rpm-800)*.012);
 const boost=round(boostTarget-(kind==='boost'?load*.42:0)+wav);
 const expectedFresh=round(150+rpm*.19+load*1.8-command*3.1);
 const effectiveFlow=kind==='restriction'?truePosition*.4:truePosition;
 const fresh=round(150+rpm*.19+load*1.8-effectiveFlow*3.1+(kind==='boost'?load*.4:0)+wav*2);
 // Electrical output is a simplified correlated fixture, not a real actuator pin specification.
 const positionV=round(.5+indicated*.04,2);
 const circuitReference=round(5+wav*.025,2);
 return {time:t,load,rpm,command,position:indicated,boostTarget,boost,expectedFresh,fresh,positionV,circuitReference};
}
function engineEvidence(obs){
 const seq=obs.samples||[],sw=obs.sweep||[],air=obs.air||null;
 const mean=(arr,fn)=>arr.length?arr.reduce((a,x)=>a+fn(x),0)/arr.length:0;
 const latest=seq.at(-1);if(!latest)return {findings:[],checks:[],summary:'Collect sensor data first.'};
 const window=seq.slice(-8);
 const p=mean(window,x=>x.position-x.command),m=mean(window,x=>x.fresh-x.expectedFresh),b=mean(window,x=>x.boost-x.boostTarget);
 const checks=[
 {id:'position',title:'EGR position vs command',value:round(p)+' percentage points',state:Math.abs(p)>8?'deviation':'normal',detail:'Mean residual over '+window.length+' samples; fictional threshold ±8 pp.'},
 {id:'airflow',title:'Fresh-air mass vs model',value:round(m)+' mg/stroke',state:Math.abs(m)>20?'deviation':'normal',detail:'Measured minus illustrative air-path reference; fictional threshold ±20 mg/stroke.'},
 {id:'boost',title:'Boost pressure vs request',value:round(b)+' kPa',state:Math.abs(b)>12?'deviation':'normal',detail:'Mean manifold pressure residual; fictional threshold ±12 kPa.'}
 ];
 const positionLow=p < -8,airHigh=m>20,boostLow=b < -12;
 let sweep=null,flow=null,ref=null;
 if(sw.length>=3){const first=sw[0],last=sw.at(-1);sweep=(last.position-first.position)/(last.command-first.command);flow=-(last.fresh-first.fresh)/(last.command-first.command);checks.push({id:'sweep',title:'Actuator response gain',value:round(sweep,2)+' pp/pp',state:sweep<.7?'deviation':'normal',detail:'Controlled simulated command sweep estimates position travel.'},{id:'flow',title:'Fresh-air response gain',value:round(flow,2)+' mg/stroke/pp',state:flow<2.3?'deviation':'normal',detail:'Fresh-air mass response to command sweep; low response indicates reduced gas-flow effect in this model.'})}
 if(air){ref=air.reference;checks.push({id:'reference',title:'Sensor reference supply',value:ref.toFixed(2)+' V',state:Math.abs(ref-5)>.2?'deviation':'normal',detail:'A normal reference does not independently prove a position sensor is accurate.'})}
 const tests=(name,description,items,actions)=>({name,description,evidence:items,actions,support:items.filter(x=>x.s==='support').length,opposition:items.filter(x=>x.s==='against').length});
 const ev=(s,t)=>({s,t});
 const candidate=[
 tests('Restricted EGR actuation','Valve travel may be unable to follow commanded position.',[ev(positionLow?'support':'against','Position tracking '+(positionLow?'lags':'does not lag')+' command'),ev(airHigh?'support':'against','Fresh-air deviation '+(airHigh?'supports':'does not support')+' reduced recirculation'),ev(sweep===null?'pending':sweep<.7?'support':'against','Controlled position response '+(sweep===null?'not tested':sweep<.7?'reduced':'tracks command')),ev(flow===null?'pending':flow<2.3?'support':'against','Airflow response '+(flow===null?'not tested':flow<2.3?'reduced':'normal in fixture'))],['Repeat position/airflow sweep at stable operating conditions.','Inspect applicable actuator, wiring and mechanical movement using OEM procedures.']),
 tests('Biased position feedback','Indicated travel may be wrong even when actual gas-flow effect is present.',[ev(positionLow?'support':'against','Indicated position '+(positionLow?'low':'not low')),ev(!airHigh&&!boostLow?'support':'against','Fresh-air and boost comparison '+(!airHigh&&!boostLow?'does not show expected flow loss':'shows another deviation')),ev(sweep===null?'pending':sweep>.7?'support':'against','Position response gain '+(sweep===null?'not tested':sweep>.7?'normal despite offset':'reduced')),ev(flow===null?'pending':flow>=2.3?'support':'against','Fresh-air response '+(flow===null?'not tested':flow>=2.3?'normal in fixture':'reduced'))],['Compare independent airflow behavior to indicated travel.','Verify sensor and circuit with correct OEM reference values.']),
 tests('Restricted EGR gas passage','Valve feedback may track normally while recirculated flow is limited.',[ev(!positionLow?'support':'against','Position tracking '+(!positionLow?'not low':'low')),ev(airHigh?'support':'against','Fresh-air residual '+(airHigh?'increased':'not increased')),ev(sweep===null?'pending':sweep>.7?'support':'against','Position response '+(sweep===null?'not tested':sweep>.7?'tracks command':'reduced')),ev(flow===null?'pending':flow<2.3?'support':'against','Fresh-air response '+(flow===null?'not tested':flow<2.3?'reduced':'normal in fixture'))],['Confirm flow response while the valve tracks position.','Inspect the EGR path using the applicable service manual.']),
 tests('Charge-air pressure loss','A charge-air leak or boost control problem may disturb measured air-path behavior.',[ev(boostLow?'support':'against','Manifold pressure '+(boostLow?'below requested value':'not significantly below target')),ev(!positionLow?'support':'against','EGR position '+(!positionLow?'tracks command':'lags command')),ev(flow===null?'pending':flow>=2.3?'support':'against','EGR airflow sweep '+(flow===null?'not tested':flow>=2.3?'responds normally':'response reduced'))],['Confirm pressure deviation across a safe test condition.','Use the appropriate workshop leak and boost-control checks.'])
 ];
 const abnormal=checks.some(c=>c.state==='deviation');
 const findings=abnormal?candidate.sort((a,b)=>(b.support-b.opposition)-(a.support-a.opposition)||b.support-a.support):[];
 return {checks,findings,summary:!abnormal?'No configured deviations in this sample window. Not a vehicle health certificate.':findings[0].opposition===0&&findings[0].evidence.every(x=>x.s!=='pending')?'Evidence supports '+findings[0].name.toLowerCase()+' within this synthetic model. Verify independently.':'Investigate '+findings[0].name.toLowerCase()+'; competing causes or missing tests remain.'};
}
function batterySample({kind='healthy',current=50,temp=25,t=0,age=0}){
 const drift=Math.sin(t*.64)*.015;const blocks=Array.from({length:14},(_,i)=>{
 const base=18+(i%4)*.6;const r=base+(kind==='weak'&&i===7?7+age*.9:kind==='connection'&&i===7?10:0);
 const ocv=15.55+(i%3)*.025-(kind==='weak'&&i===7?.12+age*.011:0);
 const v=ocv-current*r/1000+drift+(kind==='cooling'&&i>8?-.028:0);
 return {id:i+1,v:round(v,3),temp:round(temp+Math.abs(current)*.036+(kind==='cooling'&&i>8?9:0)+(kind==='connection'&&i===7?3:0),1)};
 });
 return {time:t,current,temp,blocks,voltage:round(blocks.reduce((s,b)=>s+b.v,0),2)};
}
function batteryEvidence(samples,loadPair,history){
 const x=samples.at(-1);if(!x)return null;
 const volts=x.blocks.map(b=>b.v),temps=x.blocks.map(b=>b.temp),spread=Math.max(...volts)-Math.min(...volts),heat=Math.max(...temps)-Math.min(...temps),low=x.blocks.reduce((a,b)=>a.v<b.v?a:b);
 const checks=[{title:'Block voltage spread',value:round(spread,3)+' V',state:spread>.35?'deviation':'normal',detail:'At '+x.current+' A; fictional load-dependent demonstration threshold.'},{title:'Temperature spread',value:round(heat,1)+' °C',state:heat>5?'deviation':'normal',detail:'Synthetic temperature map, not actual vehicle sensor placement.'}];
 let resistance=null,prediction=null;
 if(loadPair){const [a,b]=loadPair;resistance=a.blocks.map((v,i)=>({id:v.id,r:round((v.v-b.blocks[i].v)/(b.current-a.current)*1000,1)}));const out=resistance.reduce((a,b)=>a.r>b.r?a:b);checks.push({title:'Dynamic resistance estimate',value:'B'+out.id+' · '+out.r+' mΩ',state:out.r>25?'deviation':'normal',detail:'Estimated from fictional two-point voltage/current response; includes connection effects.'});}
 if(history&&history.length>=3){const n=history.length,mx=history.reduce((s,x)=>s+x.month,0)/n,my=history.reduce((s,x)=>s+x.r,0)/n,den=history.reduce((s,x)=>s+(x.month-mx)**2,0),slope=den?history.reduce((s,x)=>s+(x.month-mx)*(x.r-my),0)/den:0;const last=history.at(-1);const future=slope>.2?(35-last.r)/slope:null;prediction={history,slope:round(slope,2),months:future===null?null:round(Math.max(0,future),1),threshold:35,last:last.r};}
 const candidates=[];
 if(spread>.35||resistance?.some(v=>v.r>25))candidates.push({name:'Higher effective resistance / weaker block',description:'Repeat load-response test and compare open-circuit behavior; connection resistance and internal degradation are both possible.',evidence:[{s:spread>.35?'support':'pending',t:'Voltage spread under this load: '+round(spread,3)+' V'},{s:resistance?'support':'pending',t:resistance?'Two-current measurement estimates effective resistance; source not isolated.':'Controlled current comparison not completed'},{s:prediction?.slope>.2?'support':'pending',t:prediction?.slope>.2?'Observed synthetic history trends upward.':'No increasing measured history established.'}]});
 if(heat>5)candidates.push({name:'Cooling / thermal imbalance',description:'The fixture shows a large zone temperature difference. Inspect cooling performance without assuming a failed cell.',evidence:[{s:'support',t:'Temperature difference '+round(heat,1)+' °C'},{s:'pending',t:'Actual cooling airflow and sensor placement not verified.'}]});
 return {checks,candidates,resistance,prediction,low:low.id,spread:round(spread,3),heat:round(heat,1)};
}
function batteryHistory(kind){return Array.from({length:7},(_,month)=>{const a=batterySample({kind,current:20,age:month,t:0}),b=batterySample({kind,current:70,age:month,t:0});return {month,r:round((a.blocks[7].v-b.blocks[7].v)/50*1000,2)};})}
function benchCells(kind,block){return {source:'independent synthetic bench fixture',block,modules:[block*2-1,block*2].map(id=>({id,cells:Array.from({length:6},(_,i)=>({id:i+1,voltage:round(kind==='weak'&&id===16&&i===2?.19:1.28+(i%3)*.015,2)}))}))}}
const api={benchCells,engineCases,batteryCases,engineTruth,batteryTruth,engineSample,engineEvidence,batterySample,batteryEvidence,batteryHistory};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AutoLab=api;
})(typeof globalThis!=='undefined'?globalThis:this);
