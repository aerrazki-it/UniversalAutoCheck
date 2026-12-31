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
