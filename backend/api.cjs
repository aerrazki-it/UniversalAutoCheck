'use strict';
const {decode,capabilities}=require('./protocols.cjs');
const scanner=require('./scanner.cjs');
module.exports=async (req,res,file,defaultScenario=null)=>{
 function reply(status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
 if(!['127.0.0.1','localhost'].includes(req.headers.host?.split(':')[0])||
    (req.headers.origin&&req.headers.origin!=='http://'+req.headers.host))return reply(403,{error:'Local origin required'});
 if(file==='/api/protocols'&&req.method==='GET')return reply(200,capabilities);
 if(file==='/api/v1/capabilities'&&req.method==='GET')return reply(200,{version:1,simulation:!!defaultScenario,defaultScenario,vehicles:scanner.vehicles,scenarios:scanner.scenarios,protocols:capabilities});
 if(!['/api/decode','/api/v1/decode','/api/v1/explain','/api/v1/scans'].includes(file)||req.method!=='POST')return reply(404,{error:'Unknown operation'});
 if(req.headers['content-type']?.split(';')[0]!=='application/json')return reply(415,{error:'JSON required'});
 try{
  const chunks=[];let length=0;
  for await(const chunk of req){length+=chunk.length;if(length>262144)return reply(413,{error:'Payload too large'});chunks.push(chunk)}
  const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(file==='/api/v1/explain')return reply(200,scanner.explain(input?.code));
  if(file==='/api/v1/scans'){
   if(!defaultScenario)return reply(409,{error:'Simulation disabled. Start with npm start.'});
   const config=scanner.options(input,defaultScenario),controller=new AbortController();
   const cancel=()=>controller.abort();
   res.once('close',cancel);
   const timeout=setTimeout(cancel,30000);
   try{return reply(200,await scanner.simulate(config,controller.signal))}
   finally{clearTimeout(timeout);res.removeListener('close',cancel)}
  }
  return reply(200,decode(input));
 }catch(e){if(!res.destroyed)return reply(e.status===503?503:400,{error:e instanceof SyntaxError?'Invalid JSON':e.message})}
};
