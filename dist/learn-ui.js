'use strict';
const Guide=(()=>{
 const make=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n};
 let pack=null;
 function setup(refresh){
  const picker=document.getElementById('guideSource');
  function load(){
   let packs=[];
   try{packs=JSON.parse(localStorage.getItem('uac.catalog.v1')||'[]').filter(p=>p.rules?.length)}catch{}
   const first=make('option','Built-in lessons only');first.value='';
   picker.replaceChildren(first);
   for(const p of packs){
    const opt=make('option',p.vehicle+' · '+p.provider+' · '+p.reference);
    opt.value=p.key;picker.append(opt);
   }
   pack=packs.find(p=>p.key===pack?.key)||null;
   picker.value=pack?.key||'';
   picker.onchange=()=>{pack=packs.find(p=>p.key===picker.value)||null;refresh()};
  }
  load();
  window.addEventListener('storage',e=>{if(!e.key||e.key==='uac.catalog.v1'){load();refresh()}});
 }
 function circuit(type){
  const box=make('div'),ntc=type==='ntc',label=make('label',ntc?'Sensor resistance':'Wiper position');
  const slide=make('input'),result=make('output');
  slide.type='range';slide.min=ntc?'100':'0';slide.max=ntc?'10000':'100';slide.step=ntc?'100':'1';slide.value=ntc?'2500':'50';
  label.append(slide);
  slide.oninput=()=>{
   const x=Number(slide.value);
   result.textContent=x+(ntc?' Ω':'%')+' → '+Learn.voltage(type,x).toFixed(2)+' V at the controller input';
  };
  slide.oninput();
  box.append(make('p',ntc?'A fixed 2,500 Ω resistor and the sensor divide the supply voltage. Move left to model a warmer sensor.':'Slide the contact along an ideal resistive track. Real sensor operating limits vary.'),label,result,make('small','Teaching example only · independent of scan readings'));
  return box;
 }
 function guide(code,title){
  const info=Learn.lesson(code),box=make('details');box.className='lesson';
  const summary=make('summary',title);box.append(summary);
  box.ontoggle=()=>{
   if(!box.open||box.childNodes.length>1)return;
   box.append(make('p',info.text),make('small',info.circuit?'Example circuit · select a component':'Typical signal path · select a component'));
   const path=make('div'),explanation=make('p');
   path.className='signal-path';explanation.setAttribute('aria-live','polite');
   const buttons=[];
   function part(key,parent){
    const [name,text]=Learn.parts[key],b=make('button',name);b.type='button';
    b.onclick=()=>{for(const other of buttons)other.setAttribute('aria-pressed',String(other===b));explanation.textContent=text};
    buttons.push(b);parent.append(b);
   }
   if(info.circuit){
    path.className='example-circuit';
    part('supply',path);
    if(info.circuit==='ntc')part('pull',path);
    const junction=make('div');junction.className='junction';
    if(info.circuit==='position')part('position',junction);
    else junction.append(make('span','Signal ●'));
    junction.append(make('span','→'));part('input',junction);path.append(junction);
    if(info.circuit==='ntc')part('temp',path);
    part('ground',path);
   }else{
    for(const key of info.parts){
     if(buttons.length)path.append(make('span','→'));
     part(key,path);
    }
   }
   buttons[0].onclick();box.append(path,explanation);
   if(info.circuit)box.append(circuit(info.circuit));
  };
  return box;
 }
 function append(card,event,rows,virtual){
  const box=guide(event.cmd,'Explain '+event.cmd+' · '+Labels.title(event.cmd,OBD.signal));
  if(pack){
   const catalog=make('div');catalog.className='matched';
   for(const row of rows)for(const rule of Learn.matches(pack,event.cmd,row)){
    const value=Catalog.decode(rule,row.data);
    catalog.append(make('strong',row.ecu+' · '+rule.name+' · '+(value===null?'No decoded value':typeof value==='number'?Number(value.toFixed(5))+' '+rule.unit:value)));
    if(rule.description)catalog.append(make('p',rule.description));
    catalog.append(make('small',rule.id+' · bit '+rule.bit+' · '+rule.bits+' bits · '+(rule.labels?'lookup table':(rule.signed?'signed':'unsigned')+' × '+rule.mul+' / '+rule.div+' + '+rule.add)));
   }
   const source=make('small',catalog.childNodes.length?pack.vehicle+' · '+pack.provider+' · '+pack.confidence+' · '+pack.reference+' · '+(pack.credit||''):'No matching definition in this import.');
   const build=box.ontoggle;
   box.ontoggle=()=>{build();if(box.open&&!catalog.parentNode){catalog.append(source);box.append(catalog)}};
  }
  card.append(box);
  const button=card.querySelector('h4 button');
  if(button){
   button.setAttribute('aria-expanded','false');
   button.onclick=()=>{box.open=!box.open};
   const render=box.ontoggle;
   box.ontoggle=()=>{button.setAttribute('aria-expanded',String(box.open));render()};
  }
  const codes=new Set();
  for(const row of rows){
   if(['03','07','0A','020200'].includes(event.cmd)&&row.kind==='decoded')
    for(const c of row.value.split(', '))if(/^[PCBU][0-3][A-F0-9]{3}$/.test(c))codes.add(c);
   if(virtual&&event.cmd==='1902FF'&&row.name==='UDS 012300')codes.add('P0123');
  }
  for(const code of codes)card.append(guide(code,'Explain '+Labels.value(code)));
 }
 return {setup,append,guide};
})();
