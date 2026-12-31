'use strict';
const Labels=(()=>{
 const descriptions={
  P0123:'Throttle or pedal position sensor A · signal too high',
  P0401:'Too little exhaust gas is returning to the intake (EGR)',
  P0300:'Misfires detected across random or multiple cylinders',
  P0171:'Too much air relative to fuel · bank 1',
  P0172:'Too much fuel relative to air · bank 1',
  P0420:'Catalytic converter efficiency below threshold · bank 1',
  P0562:'System voltage too low',P0563:'System voltage too high',
  P0118:'Coolant temperature sensor circuit · signal too high',
  P0101:'Airflow sensor reading outside the expected range',
  P0299:'Boost pressure below target',P0402:'Excess exhaust gas recirculation',
  P0455:'Large leak detected in the fuel vapour system',
  U0100:'Lost communication with the engine or powertrain controller',
  U0121:'Lost communication with the anti-lock brake controller'
 };
 function fault(code){
  if(descriptions[code])return descriptions[code];
  if(/^P030[1-9]$/.test(code))return 'Misfire detected in cylinder '+code.slice(-1);
  const family={P:'Powertrain',U:'Vehicle network',B:'Body systems',C:'Chassis'}[code[0]];
  return (family||'Fault')+' · exact meaning needs vehicle documentation';
 }
 function value(v){
  if(v==='0 returned')return 'No codes returned';
  return String(v).split(', ').map(s=>/^[PCBU][0-3][A-F0-9]{3}$/.test(s)?s+' · '+fault(s):s).join(' / ');
 }
 function controller(id,lab){
  if(id==='Unattributed')return 'Controller unknown';
  const name=lab?({'708':'Training profile','7E8':'Virtual engine','7E9':'Second virtual controller'})[id]:null;
  return (name||'Controller')+' '+id;
 }
 const titles={
  '03':'Stored fault codes','07':'Pending faults · awaiting confirmation','0A':'Permanent emissions fault codes',
  '0101':'Check-engine light and self-tests','0105':'Engine coolant temperature','010C':'Engine speed (RPM)',
  '010D':'Vehicle speed','0110':'Fresh air entering the engine','012C':'Requested exhaust gas recirculation (EGR)',
  '012D':'EGR flow error','020200':'Fault that triggered the snapshot',
  '0902':'Vehicle identification number (VIN)','0904':'Calibration IDs','0906':'Calibration verification numbers',
  '090A':'Controller name','1902FF':'Detailed fault status','22F190':'Vehicle identification number (VIN)',
  '22F187':'Spare part number','22F189':'Software version','22F191':'Hardware number','22F18C':'Controller serial number',
  '220103':'Cluster odometer','221002':'12 V system voltage'
 };
 function title(cmd,signal){
  if(titles[cmd])return titles[cmd];
  const mode=cmd.slice(0,2),id=cmd.slice(2,4),pid=parseInt(id,16);
  if(['01','02','06','09'].includes(mode)&&pid%32===0){
   return {'01':'Available live readings','02':'Available fault snapshots','06':'Available self-tests','09':'Available vehicle information'}[mode];
  }
  if(mode==='02')return 'Fault snapshot · '+(titles['01'+id]||signal(id)||'reading');
  if(mode==='01')return signal(id)||'Live reading · definition unavailable';
  return {'06':'On-board self-test','09':'Vehicle information','22':'Controller data'}[mode]||'Diagnostic request';
 }
 function mask(data){
  const count=data.reduce((sum,n)=>sum+n.toString(2).replace(/0/g,'').length,0);
  return count+' supported '+(count===1?'item':'items')+' in this group';
 }
 return {value,controller,title,mask};
})();
if(typeof module!=='undefined')module.exports=Labels;
