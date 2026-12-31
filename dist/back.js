'use strict';
(()=>{
 const link=document.getElementById('back');
 if(!link)return;
 const usb=new URLSearchParams(location.search).get('from')==='usb';
 link.href=usb?'./usb.html':'./index.html';
 link.textContent='← Scanner · '+(usb?'USB':Workspace.vehicles[Workspace.selected()]);
})();
