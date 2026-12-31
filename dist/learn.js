'use strict';
const Learn=(()=>{
 const parts={
  supply:['5 V reference','In this example the engine controller provides a regulated voltage. Several sensors may share it, so a supply fault can affect multiple signals.'],
  position:['Position sensor','A moving contact on a resistive track changes the output voltage with angle. Other designs use magnetic sensing.'],
  ground:['Sensor return','This wire completes the circuit back to the controller. A poor return can shift the measured voltage.'],
  input:['Voltage input','The controller samples a voltage relative to its return and converts it into a number. That number still needs calibration to become a physical measurement.'],
  pull:['Pull-up resistor','A fixed resistor inside the controller connects the signal to the reference supply. Together with the sensor it sets the input voltage.'],
  temp:['Temperature sensor','A typical NTC thermistor has lower resistance when hot. In this arrangement the measured voltage falls as the engine warms.'],
  ecu:['Engine computer','The electronic control unit (ECU) processes sensor signals, calculates commands and checks whether responses make sense.'],
  crank:['Crank sensor','A toothed wheel passes a magnetic sensor. The controller measures the timing between pulses to estimate rotation speed.'],
  wheel:['Wheel sensors','Many vehicles use wheel speed signals collected by the braking controller. The source of road speed varies by vehicle.'],
  airflow:['Airflow sensor','A hot-film meter uses electrical heating to sense how much fresh air passes it. Some engines estimate airflow instead.'],
  valve:['EGR actuator','An electric motor or vacuum actuator moves a valve so some exhaust can return to the intake. This helps reduce peak combustion temperature.'],
  driver:['Output driver','The controller uses a power stage to operate a motor or solenoid. A requested position does not prove that the valve moved.'],
  battery:['12 V bus','The battery supplies low-voltage power. When the vehicle is running, an alternator or DC-to-DC converter may supply the bus.'],
  fuse:['Protected feed','A fuse protects wiring from excessive current. Resistance in connectors can cause a voltage drop when a load draws current.'],
  module:['Controller','A control module may store information, measure inputs and exchange data with other modules. Its reply address alone does not establish its physical location.'],
  memory:['Stored data','Controllers can keep identification, fault history or distance counters in non-volatile memory. Data can be shared or copied between modules.'],
  can:['CAN network','On a typical high-speed CAN bus, modules exchange digital frames using the voltage difference between CAN High and CAN Low. A gateway may route diagnostic messages.'],
  tool:['Scanner','The adapter carries the request and reply. The scanner checks the response, extracts bytes and applies a definition to display a value.']
 };
 const lessons={
  '0104':['Calculated load estimates how hard the engine is working under current conditions. It comes from the controller’s model rather than a dedicated load sensor.','airflow ecu can tool'],
  '010F':['Intake temperature helps the controller account for changes in air density. Many intake sensors use a temperature-dependent resistor.','supply pull temp ground','ntc'],
  '0142':['This measures the electrical supply as seen by the reporting controller. A difference from battery terminal voltage could be due to wiring, load or timing.','battery fuse input module'],
  '015B':['This percentage is a controller-reported hybrid battery parameter. It cannot establish remaining battery capacity or identify a weak cell.','module can tool'],
  '01A6':['This distance comes from the responding controller. A second module may repeat the same network value. Look for independent records before drawing conclusions.','wheel module memory'],
  '020200':['This is the code associated with a stored snapshot of engine conditions. Compare its recorded readings with current values.','module memory can tool'],
  '0902':['The vehicle identification number (VIN) is a 17-character identifier stored by a controller. Compare the returned number with the physical vehicle and its documents.','memory module can tool'],
  '0105':['Coolant temperature helps the engine computer adjust fuelling and fan operation. A high input voltage can correspond to a cold reading.','supply pull temp ground','ntc'],
  '010C':['RPM counts crankshaft revolutions per minute. Compare it with road speed to see how gearing changes their relationship.','crank ecu can tool'],
  '010D':['Road speed describes vehicle travel. Individual wheel speeds can differ during turns or slip.','wheel module can tool'],
  '0110':['Mass airflow reports grams of fresh air entering the engine each second. Compare readings at similar speed and load.','airflow ecu can tool'],
  '0111':['Throttle opening controls airflow. The throttle plate and the accelerator pedal can have separate sensors.','supply position ground','position'],
  '012C':['This is the exhaust gas recirculation command. The computer requests a change in flow. Check the error and fresh airflow to see how the system responded.','ecu driver valve'],
  '012D':['EGR error compares feedback with the requested recirculation. Negative error suggests less than requested. An estimate from other sensors can also be wrong.','valve airflow ecu'],
  '0101':['The check-engine light and readiness flags show whether emissions checks have run since the last reset. An incomplete check leaves a gap in the evidence.','ecu memory can tool'],
  '220103':['The first payload byte selects the distance unit. The next three encode the counter. A matching display and controller value may come from the same source.','wheel module memory'],
  '221002':['This is the voltage reported by a module. Charging state, electrical load and wiring affect the reading. A single sample cannot measure battery capacity.','battery fuse input module'],
  '03':['Stored codes record faults that met the controller’s criteria. A code identifies a detected condition. The cause still needs testing.','module memory can tool'],
  '07':['Pending means the controller has detected a fault that may need another qualifying test before confirmation. Compare the first and final checks.','module memory can tool'],
  '0A':['Permanent emissions codes can remain after a repair until the vehicle completes the relevant checks successfully.','module memory can tool'],
  '1902FF':['The controller reports diagnostic records and status bits. A fault may have occurred earlier without being active now. Exact three-byte meanings depend on the controller.','module memory can tool'],
  P0123:['Input A is above the expected range. A short to a supply, a poor return or a sensor problem can all raise the signal. Compare both position channels if available.','supply position ground','position'],
  P0401:['Less exhaust is flowing back into the intake than expected. Compare EGR command, error and fresh airflow at steady load. Restrictions, poor valve movement and biased sensing can look similar.','ecu driver valve airflow'],
  P0402:['More exhaust than expected may be returning to the intake. A valve can stick open, or airflow feedback may be misleading.','ecu driver valve airflow'],
  P0118:['High circuit voltage can result from an open sensor circuit. In this example the pull-up brings the input near the reference voltage.','supply pull temp ground','ntc'],
  P0101:['Airflow disagrees with the expected operating range. Compare the meter with engine speed and load before blaming the sensor.','airflow ecu can tool'],
  P0562:['Low voltage at the module can reflect a discharged battery, a charging issue or voltage loss along the supply or return path.','battery fuse input module'],
  P0563:['The controller measured high supply voltage. Compare other modules under the same conditions to distinguish a shared supply problem from a local reading.','battery fuse input module']
 };
 function lesson(code){
  const base=code.startsWith('02')?'01'+code.slice(2,4):code;
  let entry=lessons[code]||lessons[base];
  if(['01','02','06','09'].includes(code.slice(0,2))&&parseInt(code.slice(2,4),16)%32===0)
   entry=['Each bit in this reply marks a request the controller says it supports. A supported request can still fail to return data.','module can tool'];
  if(!entry&&code.startsWith('P03')&&/^P030[0-9]$/.test(code))entry=['Uneven crankshaft acceleration can indicate a cylinder failed to deliver expected torque. Ignition, fuel delivery and compression can all cause a misfire.','crank ecu memory'];
  if(!entry&&['09','22'].includes(code.slice(0,2)))entry=['This request reads an identifier from a controller. Check the part, software or vehicle identification against the vehicle records.','memory module can tool'];
  if(!entry&&code.startsWith('06'))entry=['The controller runs its own tests. Raw limits and results need the correct scaling before comparison.','module memory can tool'];
  if(!entry&&code.startsWith('U'))entry=['A controller reported a communication problem. Power loss, a network interruption or a sleeping module can all affect replies.','battery module can tool'];
  if(!entry)entry=[/^[PCBU]/.test(code)?'Use the reporting controller and vehicle service information to identify the exact test. This record alone cannot identify a failed component.':'This is a value reported by the controller. It may be measured or calculated. Check the matching vehicle definition for scaling and source.','module can tool'];
  return {text:(code.startsWith('02')?'This snapshot records a past fault condition. ':'')+entry[0],parts:entry[1].split(' '),circuit:entry[2]};
 }
 function matches(pack,cmd,row){
  if(!pack||!Array.isArray(pack.rules)||!row||row.ecu==='Unattributed')return [];
  return pack.rules.filter(r=>r.ecu===row.ecu&&r.cmd===cmd);
 }
 function voltage(type,x){
  return type==='ntc'?5*x/(2500+x):5*x/100;
 }
 return {parts,lesson,matches,voltage};
})();
if(typeof module!=='undefined')module.exports=Learn;
