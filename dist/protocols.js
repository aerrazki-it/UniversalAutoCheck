'use strict';
const field=id=>document.getElementById(id);
const examples={
 can:{id:2024,data:'04 41 0C 1A F8 00 00 00'},
 'can-fd':{id:2024,data:'00 09 62 F1 87 41 42 43 44 45 46 00'},
 'iso-tp':{frames:[{id:2024,data:'10 09 62 F1 87 41 42 43'},{id:2024,data:'21 44 45 46'}]},
 uds:{data:'59 02 FF 12 34 56 08'},obd:{data:'41 0C 1A F8'},
 doip:{data:'02 FD 80 01 00 00 00 0A 10 01 0E 00 62 F1 87 41 42 43'},
 someip:{data:'00 01 00 02 00 00 00 09 00 03 00 04 01 01 80 00 AB'},
 j1939:{id:0x0CF00401,data:'00 00 00 00 00 00 00 00'},
 lin:{data:'80 01 02 7C',checksum:'enhanced'},elm:{profile:'6',response:'7E8 04 41 0C 1A F8'}
};
function show(){field('input').value=JSON.stringify(examples[field('format').value],null,2);field('output').textContent='Example loaded'}
field('format').onchange=show;
field('decode').onclick=async()=>{
 try{
  const body=JSON.stringify({...JSON.parse(field('input').value),protocol:field('format').value});
  const response=await fetch('/api/decode',{method:'POST',headers:{'Content-Type':'application/json'},body});
  field('output').textContent=JSON.stringify(await response.json(),null,2)
 }catch(e){field('output').textContent=e.message}
};
fetch('/api/protocols').then(r=>r.json()).then(c=>{
 for(const key of c.offline)field('format').add(new Option(key.toUpperCase(),key));
 field('live').textContent=c.webSerial.join(' · ');
 field('pending').textContent=c.requiresDriverOrDefinitions.join(' · ');
 field('decode').disabled=false;show()
}).catch(()=>field('output').textContent='Run npm start and open http://127.0.0.1:8777/protocols.html');
