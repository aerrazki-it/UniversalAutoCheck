'use strict';
const {spawnSync}=require('node:child_process');
const path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const win=process.platform==='win32';
const env=path.join(root,'.venv');
const python=path.join(env,win?'Scripts/python.exe':'bin/python');
const requirements=path.join(__dirname,'requirements.txt');
function run(exe,args,quiet=false){
 const result=spawnSync(exe,args,{cwd:root,stdio:quiet?'ignore':'inherit',windowsHide:true});
 return result.status===0;
}
function ensure(){
 if(!fs.existsSync(python)){
  if(fs.existsSync(env))throw Error('Existing .venv is incomplete or for another OS. Move it aside and retry.');
  const candidates=win?[['py','-3'],['python'],['python3']]:[['python3'],['python']];
  const launcher=candidates.find(([exe,...args])=>run(exe,[...args,'-c','import sys,venv; sys.exit(sys.version_info < (3,10))'],true));
  if(!launcher)throw Error('Install Python 3.11 or 3.12 with venv and pip on PATH, then rerun npm start.');
  console.log('Creating the project Python environment (.venv)…');
  if(!run(launcher[0],[...launcher.slice(1),'-m','venv',env]))throw Error('Python could not create .venv. Check venv and pip support.');
 }
 const pins=fs.readFileSync(requirements,'utf8').trim().split(/\r?\n/).filter(Boolean);
 const probe=['-I','-c','import can, serial, sys, importlib.metadata as m; sys.exit(not all(m.version(k)==v for k,v in (p.split("==") for p in sys.argv[1:])))',...pins];
 if(!run(python,probe,true)){
  console.log('Installing simulator dependencies in .venv…');
  if(!run(python,['-I','-m','pip','--disable-pip-version-check','install','-r',requirements])||!run(python,probe,true))
   throw Error('Simulator setup failed. Check Python, pip and network access. For USB only run npm run usb.');
 }
}
module.exports=ensure;
if(require.main===module)try{ensure()}catch(err){console.error(err.message);process.exitCode=1}
