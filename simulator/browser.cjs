'use strict';
const assert=require('node:assert/strict');
module.exports=async base=>{
 const browser=await require('playwright-core').chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:840}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.goto(base+'/index.html');
  await page.selectOption('#scenario','2');
  await page.click('#start');
  await page.locator('#faults').getByText(/P0123/).first().waitFor();
  assert.match(await page.innerText('#finding'),/76122 mi/);
  await page.click('#practice');
  await page.locator('.app-header a').waitFor();
  assert.match(await page.innerText('body'),/RAV4/);
  await page.click('.app-header a');
  await page.locator('#faults').getByText(/P0123/).first().waitFor();
  await page.selectOption('#vehicle','tiguan');
  assert.equal(await page.innerText('#faults'),'');
  assert.equal(await page.isVisible('#vehicleReads'),false);
  await page.selectOption('#scenario','6');
  await page.click('#start');
  await page.locator('#faults').getByText(/P0401/).first().waitFor();
  assert.doesNotMatch(await page.innerText('#finding'),/RAV4|76122/);
  await page.click('a[href="./protocols.html"]');
  await page.click('#back');
  assert.equal(await page.inputValue('#vehicle'),'tiguan');
  await page.setViewportSize({width:1320,height:900});
  await page.goto(base+'/obd.html');
  await page.locator('#faults').getByText(/P0401/).first().waitFor();
  await page.goto(base+'/usb.html');
  assert.equal(await page.isVisible('#vehicle'),false);
  assert.equal(await page.innerText('#faults'),'');
  assert.deepEqual(errors,[]);
  console.log('PASS Chrome workspace navigation, session and USB isolation');
 }finally{await browser.close()}
};
