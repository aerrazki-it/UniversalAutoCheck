/* Wheel-position view of normalized scan evidence, not a separate data source. */
const tyrePositions=[['FL','Front left'],['FR','Front right'],['RL','Rear left'],['RR','Rear right']];
const tyreSelections={};
function tyreMap(group,context){
 const rows=group?.rows||[];
 const wheels=tyrePositions.map(([id,label])=>{
  const row=rows.find(r=>r.id==='vehicle.tyres.pressure'+id);
  const value=row?.value??null;
  const status=AutoInspect.tyrePressureState(value);
  return {id,label,value,status,row};
 });
 const focused=wheels.find(w=>w.id===(tyreSelections[context]||wheels.find(w=>w.status==='low')?.id||'FL'));
 const labels={low:'Low pressure',within:'Within check',unavailable:'No reading'};
 const count=wheels.filter(w=>w.status!=='unavailable').length;
 const format=w=>w.status==='unavailable'?'—':w.value.toFixed(2);
 const pressure=w=>w.status==='unavailable'?'No pressure data':format(w)+' bar · '+(w.value*14.5037738).toFixed(1)+' psi';
 const wheel=w=>'<button class="tyre-wheel tyre-'+w.id.toLowerCase()+' tyre-'+w.status+(w.id===focused.id?' tyre-selected':'')+'" data-tyre-action="'+context+':'+w.id+'" aria-pressed="'+(w.id===focused.id)+'" aria-label="'+w.label+' '+pressure(w)+' '+labels[w.status]+'"><span class="tyre-tread" aria-hidden="true"></span><span class="tyre-reading"><span class="tyre-position">'+w.label+'</span><span class="tyre-value">'+format(w)+' <small>bar</small></span><span class="tyre-psi">'+(w.status==='unavailable'?'— psi':(w.value*14.5037738).toFixed(1)+' psi')+'</span><span class="tyre-indicator"><i></i>'+labels[w.status]+'</span></span></button>';
 return '<section class="tyre-map" data-tyre-map="'+context+'" aria-label="Four tyre pressure readings"><div class="spread tyre-map-heading"><div><h3>Tyre pressure</h3><p>Tap a wheel to inspect its reading.</p></div><span class="tyre-count">'+count+' / 4 read</span></div><div class="tyre-top-label">▲ FRONT</div><div class="tyre-layout"><div class="tyre-car" aria-hidden="true"><div class="tyre-body"><div class="tyre-bonnet"></div><div class="tyre-windscreen"></div><div class="tyre-roof"></div><div class="tyre-rear-glass"></div><div class="tyre-tail"></div></div><i class="tyre-axle front"></i><i class="tyre-axle rear"></i></div>'+wheels.map(wheel).join('')+'</div><div class="tyre-detail tyre-'+focused.status+'"><div class="spread"><b>'+focused.label+' tyre</b><span class="tyre-indicator"><i></i>'+labels[focused.status]+'</span></div><div class="tyre-detail-pressure">'+pressure(focused)+'</div><p>'+(focused.status==='low'?'Below the configured 2.00 bar test threshold. Verify against the vehicle’s cold-pressure placard and inspect for leaks.':focused.status==='within'?'Not below the configured 2.00 bar test threshold. Correct inflation still depends on the vehicle placard.':'Pressure unavailable. A missing reading cannot establish tyre condition.')+'</p></div></section>';
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-tyre-action]');if(!b)return;
 const [context,id]=b.dataset.tyreAction.split(':');
 if(!tyrePositions.some(w=>w[0]===id))return;
 tyreSelections[context]=id;
 const group=state.completed&&state.inspection?.groups.find(g=>g.id==='tyres');
 const map=b.closest('[data-tyre-map]');
 map.outerHTML=tyreMap(group||null,context);
 document.querySelector('[data-tyre-action="'+context+':'+id+'"]')?.focus({preventScroll:true});
});
