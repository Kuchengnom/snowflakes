// Run from the repository root with the studio served at 127.0.0.1:8782.
const fs = require('node:fs');
const {chromium}=require('playwright');
const dir='prototype/edition/';
const {recipe}=JSON.parse(fs.readFileSync(dir+'score.json'));
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-webgpu']});
  try {
    const page=await browser.newPage({viewport:{width:1100,height:940}});
    page.on('pageerror',console.error);
    await page.goto('http://127.0.0.1:8782/prototype/timeline.html');
    await page.addStyleTag({content:'#gpu-stage {position:fixed!important; inset:0 auto auto 0!important;width:640px!important;height:640px!important}'});
    await page.waitForSelector('#gpu-stage canvas');
    // Frame the finished plate first, then hold the same camera for all five views.
    await page.evaluate(r=>snowflakeTimeline.restore(r),recipe);
    await page.waitForFunction(()=>document.querySelector('#gpu-stage').dataset.time==='100'
      && !document.querySelector('#download-bundle').disabled,null,{timeout:90000});
    await page.mouse.move(350,320);
    await page.mouse.down();
    await page.mouse.move(350,428,{steps:10});
    await page.mouse.up();
    for(const time of [0,25,50,75,100]){
      await page.evaluate(t=>{snowflakeTimeline.time=t},time);
      await page.waitForFunction(t=>document.querySelector('#gpu-stage').dataset.time===String(t)
        && !document.querySelector('#download-bundle').disabled,time,{timeout:90000});
      const data=await page.locator('#gpu-stage canvas').evaluate(c=>c.toDataURL());
      fs.writeFileSync(dir+time+'.png',Buffer.from(data.split(',')[1],'base64'));
    }
    await page.click('#open-library');
    await page.fill('#recipe-name','Snowflakes / Study 01');
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download-bundle')]);
    await download.saveAs(dir+'study.zip');
  }finally{await browser.close()}
})();
