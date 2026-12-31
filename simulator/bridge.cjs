'use strict';
const {spawn}=require('node:child_process');
const path=require('node:path'),fs=require('node:fs');
const scenarios=['normal','fault','missing','broken-vin','egr-reference','egr-restricted'];
function launch(scenario){
 if(!scenarios.includes(scenario))throw Error('Unknown scenario');
 const win=process.platform==='win32';
 const venv=path.join(__dirname,'..','.venv',win?'Scripts/python.exe':'bin/python');
 const child=spawn(fs.existsSync(venv)?venv:win?'python':'python3',['-I',path.join(__dirname,'elm.py'),'--scenario',scenario],{stdio:['pipe','pipe','inherit']});
 let pending,buffer='',closed=false;
 function finish(err,value){
  if(!pending)return;
  const p=pending;pending=null;clearTimeout(p.timer);
  if(err)p.reject(err);else p.resolve(value)
 }
 function close(){
  closed=true;finish(Error('Emulator stopped. Check Python dependencies.'));
  if(!child.killed)child.kill();
 }
 child.on('error',close);child.on('exit',close);child.stdin.on('error',close);
 child.stdout.setEncoding('ascii').on('data',chunk=>{
  buffer+=chunk;
  if(buffer.endsWith('>')){const value=buffer.slice(0,-1).trim();buffer='';finish(null,value)}
 });
 function send(cmd){
  return new Promise((resolve,reject)=>{
   if(closed||pending||typeof cmd!=='string'||!/^[0-9A-Z]{2,16}$/.test(cmd))return reject(Error('Invalid or busy simulator'));
   pending={resolve,reject,timer:setTimeout(close,8000)};
   child.stdin.write(cmd+'\r')
  })
 }
 return {close,send}
}
module.exports={launch,scenarios};
