const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'dist');
const mime={'.json':'application/json','.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.csv':'text/csv'};
const api=require('./backend/api.cjs');
const simulate=process.argv.includes('--simulate');
let lab,defaultScenario=null;
const server=http.createServer((req,res)=>{
 const file=req.url.split('?')[0];
 if(lab&&file==='/api/sim'){
  if(req.method!=='POST'||req.headers.host!=='127.0.0.1:8777'||req.headers.origin!=='http://127.0.0.1:8777'||!req.headers['x-elm']){res.writeHead(403);return res.end()}
  res.setHeader('Cache-Control','no-store');
  lab.send(req.headers['x-elm']).then(answer=>res.end(answer),err=>{res.writeHead(503);res.end(err.message)});
  return
 }
 if(file==='/api/importers'&&req.method==='GET'){
  const dir=path.join(root,'plugins');
  const names=fs.existsSync(dir)?fs.readdirSync(dir).filter(name=>/^[a-z]+$/.test(name)&&fs.existsSync(path.join(dir,name,'import.js'))):[];
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
  return res.end(JSON.stringify(names));
 }
 if(file.startsWith('/api/'))return api(req,res,file,defaultScenario);
 const target=path.resolve(root,'.'+(file==='/'||file==='/index.html'||file==='/usb.html'?'/obd.html':file)),type=mime[path.extname(target)];
 if(!type||!target.startsWith(root+path.sep)||!['GET','HEAD'].includes(req.method)){res.writeHead(404);return res.end()}
 fs.readFile(target,(err,data)=>{if(err){res.writeHead(404);return res.end()}
 if(lab&&target===path.join(root,'obd.html')){
  const usb=file==='/usb.html';
  const link=usb?'<a href="/obd.html">Open simulator</a>':'<a href="/usb.html">Open USB scanner</a>';
  data=data.toString().replace('</header>',link+'</header>');
  if(!usb)data=data.replace('<html lang=','<html data-simulator="true" data-scenario="'+defaultScenario+'" lang=');
 }
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(data)})
});module.exports=server;
async function start(){
 if(simulate){
  const scenario=process.argv.find(a=>a.startsWith('--scenario='))?.slice(11)||'normal';
  require('./simulator/setup.cjs')();
  defaultScenario=scenario;
  lab=require('./simulator/bridge.cjs').launch(scenario);
  process.once('exit',lab.close);
  const identity=await lab.send('ATZ');
  if(!identity.includes('UAC-SIM '+scenario))throw Error('Unexpected simulator identity');
  console.log('Ready:',identity);
 }
 server.once('error',fail);
 server.listen(8777,'127.0.0.1',()=>{
  const url='http://127.0.0.1:8777/index.html';
  console.log((lab?'Simulation':'USB scanner')+' · '+url);
  if(lab)console.log('USB scanner · http://127.0.0.1:8777/usb.html');
  if(process.platform==='win32'&&process.argv.includes('--open')&&!process.argv.includes('--no-open'))
   require('node:child_process').spawn('explorer.exe',[url]).on('error',()=>console.log('Open the URL manually.'));
 });
}
function fail(err){
 lab?.close();
 console.error(err.code==='EADDRINUSE'?'Port 8777 is busy. Stop the other scanner with Ctrl+C and retry.':err.message);
 process.exitCode=1;
}
if(require.main===module)start().catch(fail);
