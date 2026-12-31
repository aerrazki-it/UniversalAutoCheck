'use strict';
const {decode,capabilities}=require('./protocols.cjs');
module.exports=async (req,res,file)=>{
 function reply(status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
 if(!['127.0.0.1','localhost'].includes(req.headers.host?.split(':')[0])||
    (req.headers.origin&&req.headers.origin!=='http://'+req.headers.host))return reply(403,{error:'Local origin required'});
 if(file==='/api/protocols'&&req.method==='GET')return reply(200,capabilities);
 if(file!=='/api/decode'||req.method!=='POST')return reply(404,{error:'Unknown operation'});
 if(req.headers['content-type']?.split(';')[0]!=='application/json')return reply(415,{error:'JSON required'});
 try{
  const chunks=[];let length=0;
  for await(const chunk of req){length+=chunk.length;if(length>262144)return reply(413,{error:'Payload too large'});chunks.push(chunk)}
  const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  return reply(200,decode(input));
 }catch(e){return reply(400,{error:e instanceof SyntaxError?'Invalid JSON':e.message})}
};
