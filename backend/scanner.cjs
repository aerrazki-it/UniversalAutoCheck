'use strict';
const OBD=require('../dist/obd.js'),Advanced=require('../dist/advanced.js');
const VehicleReads=require('../dist/vehicle-reads.js'),Report=require('../dist/report.js');
const airpath=require('../dist/airpath.js'),Workspace=require('../dist/session.js');
const {decode}=require('./protocols.cjs');
const {launch}=require('../simulator/bridge.cjs');
function options(input,defaultScenario){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['vehicle','scenario','cycles','uds','vehicleReads'].includes(k)))throw Error('Invalid scan options');
 const {vehicle='rav4',scenario=defaultScenario,cycles=5,uds=false,vehicleReads=vehicle==='rav4'}=input;
 if(typeof vehicle!=='string'||!Object.hasOwn(Workspace.vehicles,vehicle)||!Workspace.names.includes(scenario)||
    ![0,2,5,10].includes(cycles)||typeof uds!=='boolean'||typeof vehicleReads!=='boolean')throw Error('Invalid vehicle, scenario or scan settings');
 if(vehicleReads&&vehicle!=='rav4')throw Error('Extended training reads require the RAV4 profile');
 return {vehicle,scenario,cycles,uds,vehicleReads};
}
// A transport owns its diagnostic session. Never share a mutable adapter between scans.
async function acquire(config,send,signal){
 const {vehicle,scenario,cycles,uds,vehicleReads}=config;
 const result={version:1,source:'simulation',vehicle,vehicleName:Workspace.vehicles[vehicle],scenario,cycles,
  profile:'6',udsRequested:uds,started:new Date().toISOString(),setup:[],events:[],samples:[]};
 async function request(cmd){
  signal?.throwIfAborted();
  const response=await send(cmd);
  if(cmd.startsWith('AT')){
   result.setup.push({cmd,response});
   if(cmd==='ATZ'?!response.includes('UAC-SIM '+scenario):response!=='OK')throw Error('Virtual adapter setup failed');
  }
  return response;
 }
 for(const cmd of OBD.setup('6'))await request(cmd);
 const log=e=>result.events.push(e);
 await OBD.scan(request,log,{cycles,refreshPending:true,onSample:e=>result.samples.push(e),
  parse:(response,profile)=>decode({protocol:'elm',profile,response})});
 if(vehicleReads){
  result.trainingProfile='RAV4 example · 700/708';
  await VehicleReads.run(request,log,OBD.frames);
 }
 if(uds)await Advanced.identify(request,log,OBD.frames,true);
 result.airpath=airpath(result.events,result.samples);
 result.coverage=OBD.coverage(result.events);
 result.summary=Report.summarize(result.events);
 result.ended=new Date().toISOString();
 result.status='Scan finished. Review the fault summary and any missing readings.';
 return result;
}
let active=0;
async function simulate(config,signal){
 if(active>=3)throw Object.assign(Error('Simulator busy. Retry shortly.'),{status:503});
 const adapter=launch(config.scenario);
 active++;
 const close=()=>adapter.close();
 signal.addEventListener('abort',close,{once:true});
 try{return await acquire(config,adapter.send,signal)}
 finally{signal.removeEventListener('abort',close);close();active--}
}
module.exports={options,acquire,simulate,explain:Report.explain,vehicles:Workspace.vehicles,scenarios:Workspace.names};
