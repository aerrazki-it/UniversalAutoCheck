'use strict';
// The lab exposes only these two read identifiers. Imported JSON never selects commands.
const VehicleReads=(()=>{
 const reads=['220103','221002'];
 function permitted(virtual,profile,enabled,cmd){
  return virtual===true&&profile==='6'&&enabled===true&&['ATSH700','ATSH7DF',...reads].includes(cmd);
 }
 function extract(cmd,response,frames){
  const {out,errors}=frames(response,true);
  if(errors.length||out.length!==1||out[0].ecu!=='708')throw Error('Expected one intact reply from 708');
  const [service,hi,lo,...data]=out[0].bytes;
  if(service===0x7f&&hi===0x22)throw Error('Read rejected by ECU');
  if(!reads.includes(cmd)||service!==0x62||hi*256+lo!==parseInt(cmd.slice(2),16)||
     data.length!==(cmd==='220103'?4:2))throw Error('Wrong identifier or payload length');
  if(cmd==='220103'){
   const unit=({1:'km',2:'mi'})[data[0]];
   if(!unit)throw Error('Unknown distance unit');
   return {ecu:'708',kind:'decoded',data,name:'Cluster odometer',value:(data[1]*65536+data[2]*256+data[3])+' '+unit};
  }
  return {ecu:'708',kind:'decoded',data,name:'12 V system voltage',value:((data[0]*256+data[1])*12.207/10000).toFixed(2)+' V'};
 }
 async function run(send,log,frames){
  if(await send('ATSH700')!=='OK')throw Error('Cannot select lab ECU');
  try{
   for(const cmd of reads){
    const response=await send(cmd);
    const event={cmd,mode:'22',response,time:new Date().toISOString(),rows:[],errors:[]};
    try{event.rows.push(extract(cmd,response,frames))}catch(e){event.errors.push(e.message)}
    log(event);
    if(event.errors.length)break;
   }
  }finally{
   if(await send('ATSH7DF')!=='OK')throw Error('Cannot restore functional addressing');
  }
 }
 return {permitted,run,extract};
})();
if(typeof module!=='undefined')module.exports=VehicleReads;
