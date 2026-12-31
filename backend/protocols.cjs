'use strict';
const obd=require('../dist/obd.js'),advanced=require('../dist/advanced.js');
function check(condition,message){if(!condition)throw new Error(message)}
const hex=b=>Buffer.from(b).toString('hex').toUpperCase();
function bytes(text){
 check(typeof text==='string'&&text.length<=131072,'Expected a hex string');
 const s=text.replace(/\s/g,'');
 check(s.length>0&&s.length%2===0&&/^[a-f0-9]+$/i.test(s),'Invalid hex bytes');
 return Buffer.from(s,'hex');
}
function can(record,fd=false){
 const {id}=record,b=bytes(record.data);
 check(Number.isInteger(id)&&id>=0&&id<=0x1fffffff,'CAN ID must be a numeric 11 or 29 bit identifier');
 check(b.length<=8||(fd&&[12,16,20,24,32,48,64].includes(b.length)),'Invalid CAN payload size');
 return {id,length:b.length,data:hex(b)}
}
// Normal addressing, one direction and one responder per request. Reject truncated transfers.
function isotp({frames,fd=false}){
 check(Array.isArray(frames)&&frames.length&&frames.length<=1024,'Expected 1–1024 frames');
 const id=frames[0]?.id;
 const list=frames.map(f=>{check(f?.id===id,'Mixed CAN responders');can(f,fd===true);return bytes(f.data)});
 const first=list[0],kind=first[0]>>4;
 if(kind===0){
  const escape=first.length>8,n=escape?first[1]:first[0],offset=escape?2:1;
  check(list.length===1&&n>0&&n<=first.length-offset&&(!escape||(first[0]===0&&n>=8)),'Invalid single frame');
  return {id,data:hex(first.subarray(offset,offset+n))};
 }
 check(kind===1&&first.length>=8,'Expected first frame');
 const n=first.readUInt16BE()&4095;
 check(n>(first.length===8?7:first.length-2),'Invalid or unsupported long length');
 const chunks=[first.subarray(2)];
 let remaining=n-first.length+2;
 for(let i=1;i<list.length;i++){
  const f=list[i];
  check(remaining>0&&f[0]===(0x20|(i%16)),'Unexpected consecutive frame or sequence');
  check(f.length<=first.length&&f.length>=Math.min(remaining+1,first.length),'Short or inconsistent consecutive frame');
  const part=f.subarray(1,remaining+1);chunks.push(part);remaining-=part.length;
 }
 check(remaining===0,'Incomplete transfer');
 return {id,data:hex(Buffer.concat(chunks))}
}
function uds(b){
 if(b[0]===0x7f){check(b.length===3,'Invalid negative response');return {negative:true,service:b[1],reason:b[2]}}
 if(b[0]===0x59&&b[1]===2){
  const faults=advanced.faultStatus([...b]);check(faults,'Invalid DTC status');return {faults}
 }
 if(b[0]===0x62){
  check(b.length>=4,'Truncated DID');const did=hex(b.subarray(1,3)),raw=b.subarray(3),name=advanced.ids[did];
  const printable=raw.every(v=>v>=32&&v<127);
  return {did,name:name||'Unmapped identifier',data:hex(raw),...(name&&printable&&(did!=='F190'||/^[A-HJ-NPR-Z0-9]{17}$/.test(raw.toString()))?{text:raw.toString()}: {})};
 }
 return {service:b[0],data:hex(b),interpretation:'raw'}
}
function doip(b){
 check(b.length>=8&&[2,3].includes(b[0])&&(b[0]^b[1])===255&&b.readUInt32BE(4)===b.length-8,'Invalid DoIP header or length');
 const type=b.readUInt16BE(2);
 if(type!==0x8001)return {type,data:hex(b.subarray(8))};
 check(b.length>=13,'Missing logical addresses or payload');
 return {type,source:b.readUInt16BE(8),target:b.readUInt16BE(10),response:uds(b.subarray(12))}
}
function someip(b){
 check(b.length>=16&&b.readUInt32BE(4)===b.length-8&&b[12]===1,'Invalid SOME/IP packet');
 return {service:b.readUInt16BE(),methodOrEvent:b.readUInt16BE(2),client:b.readUInt16BE(8),session:b.readUInt16BE(10),interfaceVersion:b[13],messageType:b[14],returnCode:b[15],data:hex(b.subarray(16))}
}
function lin({data,checksum}){
 const b=bytes(data),pid=b[0],id=pid&63,bit=i=>(id>>i)&1;
 check(b.length>=3&&b.length<=10&&['classic','enhanced'].includes(checksum),'Expected protected ID, 1–8 bytes, checksum and checksum type');
 check((pid>>6)===((bit(0)^bit(1)^bit(2)^bit(4))|((1^bit(1)^bit(3)^bit(4)^bit(5))<<1)),'LIN parity mismatch');
 check(id<60||checksum==='classic','Diagnostic LIN requires classic checksum');
 let sum=checksum==='enhanced'?pid:0;
 for(const x of b.subarray(1,-1)){sum+=x;if(sum>255)sum-=255}
 check(255-sum===b.at(-1),'LIN checksum mismatch');
 return {id,data:hex(b.subarray(1,-1))}
}
function j1939(r){
 const {id,data}=can(r),pf=(id>>16)&255;
 return {priority:id>>26,pgn:((id>>8)&0x3ffff)&(pf<240?0x3ff00:0x3ffff),source:id&255,destination:pf<240?(id>>8)&255:null,data};
}
function obdResponse(b){
 check(b[0]>=0x41&&b[0]<=0x4a,'Expected OBD positive response');
 const mode=hex([b[0]-64]),coded=['03','07','0A'].includes(mode),offset=coded?1:mode==='02'?3:2;
 check(b.length>offset,'Truncated OBD response');
 const id=coded?'':hex([b[1]]),a=[...b.subarray(offset)];
 const value=obd.decode(mode,id,a);
 return {mode,id,...(mode==='02'?{frame:b[2]}:{}),data:hex(a),decoded:value}
}
const parsers=new Map([
 ['can',r=>can(r)],['can-fd',r=>can(r,true)],['iso-tp',isotp],
 ['uds',r=>uds(bytes(r.data))],['obd',r=>obdResponse(bytes(r.data))],
 ['doip',r=>doip(bytes(r.data))],['someip',r=>someip(bytes(r.data))],
 ['j1939',j1939],['lin',lin],
 ['elm',r=>{check(typeof r.response==='string'&&r.response.length<=65536&&/^[1-9]$/.test(String(r.profile)),'Invalid adapter response');return obd.parseAdapter(r.response,String(r.profile))}]
]);
const capabilities={
 webSerial:['ISO 15765-4 CAN','SAE J1850 PWM / VPW','ISO 9141-2','ISO 14230-4 KWP','OBD-II subset','optional UDS identification / status on profile 6'],
 offline:[...parsers.keys()],
 requiresDriverOrDefinitions:['OBDonUDS mapping','FlexRay','MOST','SENT','PSI5','CXPI','TPMS RF / BLE','A2B','GMSL','FPD-Link','SPI','I2C','UART device formats','XCP','CCP','OEM signals'],
 network:'Local decode only. No Ethernet vehicle connection.'
};
function decode(r){check(r&&parsers.has(r.protocol),'Unsupported protocol');return parsers.get(r.protocol)(r)}
module.exports={decode,capabilities};
