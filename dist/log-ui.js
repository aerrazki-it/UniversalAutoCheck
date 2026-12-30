'use strict';
let recording,version=0;
function resetLog(){
 version++;recording=null;review=null;paintPack();el('analysis').hidden=true;el('channel').replaceChildren();el('logStatus').textContent='';
 el('plot').getContext('2d').clearRect(0,0,1200,240);el('stats').replaceChildren();el('point').replaceChildren()
}
el('clearLog').onclick=()=>{resetLog();el('csv').value=''};
el('csv').onchange=async()=>{
 resetLog();const file=el('csv').files[0],v=version;if(!file)return;
 try{
  if(file.size>5000000)throw Error('Select a file smaller than 5 MB.');
  const bytes=await file.arrayBuffer();if(v!==version)return;
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{text=new TextDecoder('windows-1252').decode(bytes)}
  recording=Advanced.parse(text);review=HybridReview.inspect(recording);
  for(const s of recording.signals)el('channel').append(node('option',s.label+' · '+s.id+' '+s.unit));
  el('sample').max=el('sample').value=1;el('sample').max=recording.rows.length;el('sample').value=recording.rows.length;
  el('logStatus').textContent='Imported · '+recording.signals.length+' numeric channels · '+recording.rows.length+' samples';
  el('analysis').hidden=false;plotLog()
 }catch(e){el('logStatus').textContent=e.message}
};
function plotLog(){
 paintPack();
 const s=recording.signals[el('channel').selectedIndex],idx=Number(el('sample').value)-1;
 const c=el('plot').getContext('2d'),x=i=>12+1176*i/Math.max(1,s.values.length-1),y=n=>s.max===s.min?120:224-208*(n-s.min)/(s.max-s.min);
 el('stats').replaceChildren(node('p','Min '+s.min+' '+s.unit),node('p','Max '+s.max+' '+s.unit),node('p',s.values.filter(v=>v===null).length+' gaps'));
 c.clearRect(0,0,1200,240);c.lineWidth=4;c.strokeStyle='#49dbc0';c.beginPath();let gap=true;
 s.values.forEach((n,i)=>{if(n===null){gap=true;return}if(gap){c.moveTo(x(i)-2,y(n));gap=false}c.lineTo(x(i),y(n))});c.stroke();
 c.beginPath();c.strokeStyle='#ffc279';c.moveTo(x(idx),0);c.lineTo(x(idx),240);c.stroke();
 el('point').textContent='Sample '+(idx+1)+(s.time>=0?' · Time '+(recording.rows[idx][s.time]||'unknown'):'')+' · '+(s.values[idx]===null?'Unavailable':s.values[idx]+' '+s.unit);
}
el('channel').onchange=el('sample').oninput=plotLog;
let review=null;
function paintPack(){
 const panel=el('hybridPanel');panel.hidden=!review;panel.replaceChildren();if(!review)return;
 const r=review.sample(Number(el('sample').value)-1);
 panel.append(node('h3','Hybrid battery · imported CSV'),node('p',review.block.length+' supplied blocks · '+review.complete+' of '+recording.rows.length+' rows comparable'));
 const tiles=node('div','');tiles.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(109px,1fr));gap:8px';
 review.block.forEach((b,i)=>{
  const n=r.volts[i],valid=Number.isFinite(n)&&n>0;
  const tile=node('button','Block '+b.id);tile.type='button';
  tile.append(node('div',valid?n+' V':'Unavailable'));
  if(valid&&r.spread>0&&n===r.low){tile.append(node('small','Lowest'));tile.style.borderColor='var(--yellow)'}
  if(valid&&r.spread>0&&n===r.high)tile.append(node('small','Highest'));
  const channel=recording.signals.findIndex(s=>s.i===b.i);tile.disabled=channel<0;
  tile.onclick=()=>{el('channel').selectedIndex=channel;plotLog()};tiles.append(tile)
 });
 panel.append(tiles);
 const show=(v,u)=>v==null?'—':v+' '+u;
 panel.append(node('p','Row '+(r.index+1)+' · Spread '+show(r.spread,'V')+' · Current '+show(r.current,'A')+' · SOC '+show(r.soc,'%')));
 panel.append(node('p',r.temps.length?review.temp.map((t,i)=>'T'+t.id+' '+show(r.temps[i],'°C')).join(' · '):'Temperature unavailable'));
 if(review.peak){
 const jump=node('button','Largest spread · '+review.peak.spread+' V · row '+(review.peak.index+1));jump.onclick=()=>{el('sample').value=review.peak.index+1;plotLog()};panel.append(jump)
 }
 panel.append(node('p','Only supplied blocks in the same row are compared. Confirm simultaneous sampling and pack coverage. A low value alone cannot identify a failed cell or predict remaining life.'))
}
