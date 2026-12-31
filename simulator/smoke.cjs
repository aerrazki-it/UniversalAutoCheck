const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');

const base='http://127.0.0.1:8777';
async function verify(){
 const sim=await (await fetch(base+'/obd.html')).text();
 const usb=await (await fetch(base+'/usb.html')).text();
 assert.match(sim,/data-simulator="true"/);
 assert.match(sim,/Open USB scanner/);
 assert.doesNotMatch(usb,/data-simulator="true"/);
 assert.match(usb,/Open simulator/);
 const send=async cmd=>(await fetch(base+'/api/sim',{method:'POST',headers:{Origin:base,'X-ELM':cmd}})).text();
 assert.match(await send('ATZ'),/UAC-SIM normal/);
 assert.match(await send('010C'),/7E8 04 41 0C 1A F8/);
 for(const path of ['/','/index.html'])assert.equal(await (await fetch(base+path)).text(),sim);
 const scan=body=>fetch(base+'/api/v1/scans',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const [rav,tig]=await Promise.all([{vehicle:'rav4',scenario:'normal'},{vehicle:'tiguan',scenario:'egr-restricted'}].map(async v=>(await scan(v)).json()));
 assert.ok(rav.events.some(e=>e.cmd==='220103'));
 assert.equal(rav.summary.faults.length,0);
 assert.equal(tig.vehicle,'tiguan');assert.ok(!tig.events.some(e=>e.cmd==='220103'));
 assert.equal(tig.summary.faults[0].code,'P0401');
 assert.equal((await scan({vehicle:'prius',vehicleReads:true})).status,400);
 if(process.env.UAC_BROWSER)await require('./browser.cjs')(base);
 console.log('PASS simulator, USB route separation and virtual RPM');
}
async function main(){
 if(process.argv.includes('--running'))return verify();
 const child=spawn(process.execPath,['server.cjs','--simulate'],{stdio:['ignore','pipe','inherit']});
 try{
  await new Promise((resolve,reject)=>{
   let output='';
   const timer=setTimeout(()=>reject(Error('Startup timed out')),90000);
   child.once('exit',()=>{clearTimeout(timer);reject(Error('Server exited before ready'))});
   child.stdout.on('data',chunk=>{
    output+=chunk;
    if(output.includes('USB scanner ·')){clearTimeout(timer);resolve()}
   });
  });
  await verify();
 }finally{child.kill()}
}
main().catch(err=>{console.error(err);process.exitCode=1});
