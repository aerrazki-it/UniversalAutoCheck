const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'dist');
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.csv':'text/csv'};
const api=require('./backend/api.cjs');
const simulate=process.argv.includes('--simulate');
let lab;
if(simulate){
 const scenario=process.argv.find(a=>a.startsWith('--scenario='))?.slice(11)||'normal';
 lab=require('./simulator/bridge.cjs').launch(scenario);
 process.once('exit',lab.close);
}
const server=http.createServer((req,res)=>{
 const file=req.url.split('?')[0];
 if(lab&&file==='/api/sim'){
  if(req.method!=='POST'||req.headers.host!=='127.0.0.1:8777'||req.headers.origin!=='http://127.0.0.1:8777'||!req.headers['x-elm']){res.writeHead(403);return res.end()}
  res.setHeader('Cache-Control','no-store');
  lab.send(req.headers['x-elm']).then(answer=>res.end(answer),err=>{res.writeHead(503);res.end(err.message)});
  return
 }
 if(file.startsWith('/api/'))return api(req,res,file);
 const target=path.resolve(root,'.'+(file==='/'?'/obd.html':file)),type=mime[path.extname(target)];
 if(!type||!target.startsWith(root+path.sep)||!['GET','HEAD'].includes(req.method)){res.writeHead(404);return res.end()}
 fs.readFile(target,(err,data)=>{if(err){res.writeHead(404);return res.end()}
 if(lab&&target===path.join(root,'obd.html'))data=data.toString().replace('<html lang=','<html data-simulator="true" lang=');
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(data)})
});module.exports=server;
if(require.main===module)server.listen(8777,'127.0.0.1',()=>{console.log('Open http://127.0.0.1:8777/obd.html in desktop Chrome or Edge');if(process.platform==='win32'&&process.argv.includes('--open'))require('node:child_process').spawn('explorer.exe',['http://127.0.0.1:8777/obd.html'])});
