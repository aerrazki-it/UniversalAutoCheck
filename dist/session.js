'use strict';
const Workspace=(()=>{
 const vehicles={rav4:'Toyota RAV4',tiguan:'Volkswagen Tiguan',prius:'Toyota Prius',lexus:'Lexus UX 250h'};
 const names=['normal','fault','missing','broken-vin','egr-reference','egr-restricted'];
 function read(key){try{return JSON.parse(sessionStorage.getItem('uac.v1.'+key))}catch{return null}}
 function write(key,value){try{sessionStorage.setItem('uac.v1.'+key,JSON.stringify(value))}catch{}}
 function selected(){const value=read('vehicle');return Object.hasOwn(vehicles,value)?value:'rav4'}
 function select(key){
  if(!Object.hasOwn(vehicles,key))throw Error('Unknown vehicle');
  if(key!==selected())write('result',null);
  write('vehicle',key);
 }
 return {vehicles,names,read,write,selected,select};
})();
if(typeof module!=='undefined')module.exports=Workspace;
