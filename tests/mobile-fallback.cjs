// Run with Playwright and Chrome against a locally served repository root.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({
      viewport:{width:390,height:844}, isMobile:true, hasTouch:true, colorScheme:'light',
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => Object.defineProperty(navigator,'gpu',{value:undefined}));
    const base = process.env.BASE_URL || 'http://127.0.0.1:8734';
    await page.goto(base + '/prototype/');
    await page.waitForFunction(() => window.__snowflake?.fallback);
    const theme = () => page.locator('html').getAttribute('data-theme');
    assert.equal(await theme(), 'light');
    await page.click('#btn-theme');
    await page.reload();
    await page.waitForFunction(() => window.__snowflake?.fallback);
    assert.equal(await theme(), 'dark');
    await page.click('#btn-theme');
    await page.click('#btn-panel');
    assert.equal(await page.getAttribute('#btn-panel','aria-expanded'), 'true');
    await page.click('#btn-panel');
    for (const [width,height] of [[390,844],[844,390],[390,844]]) {
      await page.setViewportSize({width,height});
      // Check every projected vertex against the actual viewport after each resize.
      await page.waitForFunction(() => {
        const {camera,mesh,renderer} = window.__snowflake.view;
        const canvas = renderer.domElement;
        if (Math.abs(camera.aspect - canvas.clientWidth / canvas.clientHeight) > 0.001) return false;
        const positions = mesh.geometry.attributes.position;
        if (!positions?.count) return false;
        const point = mesh.position.clone();
        for (let i=0; i<positions.count; i++) {
          point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld).project(camera);
          if (!(Math.abs(point.x)<1 && Math.abs(point.y)<1 && Math.abs(point.z)<1)) return false;
        }
        return document.documentElement.scrollWidth <= innerWidth;
      });
    }
    await page.click('#fallback > a');
    assert.equal(await page.inputValue('#growth-mode'), 'schematic');
    await page.waitForFunction(() => {
      const canvas = document.getElementById('crystal');
      return canvas.getContext('2d').getImageData(canvas.width/2, canvas.height/2, 1, 1).data[3] > 0;
    });
    assert.deepEqual(errors, []);
    console.log('Passed theme persistence, mobile panel, fallback framing and schematic rendering');
  } finally {
    await browser.close();
  }
})();
