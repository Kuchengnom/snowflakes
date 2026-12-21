// Run with Playwright, Chrome and the repository served on localhost:8734.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {createHash} = require('node:crypto');

function unzipStored(bytes) {
  const files = {};
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    assert.equal(bytes.readUInt16LE(offset + 8), 0);
    const size = bytes.readUInt32LE(offset + 18);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const extraLength = bytes.readUInt16LE(offset + 28);
    const name = bytes.toString('utf8', offset + 30, offset + 30 + nameLength);
    const start = offset + 30 + nameLength + extraLength;
    files[name] = bytes.subarray(start, start + size);
    offset = start + size;
  }
  assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
  return files;
}

(async () => {
  const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-webgpu']});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    await page.goto('http://127.0.0.1:8734/prototype/timeline.html');
    const recipe = () => page.evaluate(() => window.snowflakeTimeline.recipe());
    const exportModel = async () => {
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download-model')]);
      const bytes = await fs.readFile(await download.path());
      assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
      assert.equal(bytes.readUInt32LE(4), 2);
      assert.equal(bytes.readUInt32LE(8), bytes.length);
      const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      assert.equal(gltf.meshes.length, 1);
      assert.equal(gltf.nodes.length, 1);
      const count = gltf.accessors[gltf.meshes[0].primitives[0].indices].count;
      assert(count > 0);
      assert.equal(count, 3 * Number(await page.getAttribute('#gpu-stage','data-triangles')));
      console.log(download.suggestedFilename(), count / 3, 'triangles');
      return bytes;
    };
    await page.selectOption('#form-preset','14');
    await page.selectOption('#vapour-boundary','reservoir');
    await page.fill('#key-time','32');
    await page.press('#key-time','Tab');
    await page.evaluate(() => {
      const scrub = document.querySelector('#scrub');
      scrub.value = '4';
      scrub.dispatchEvent(new Event('input'));
    });
    await page.click('#open-library');
    const original = await recipe();
    assert.equal(original.tracks.gamma[1].time, 32);
    assert.equal(original.time, 4);
    await page.fill('#recipe-name','Test <A>');
    await page.click('#save-recipe button');
    const first = await exportModel();
    const [archive] = await Promise.all([page.waitForEvent('download'), page.click('#download-bundle')]);
    const files = unzipStored(await fs.readFile(await archive.path()));
    assert.deepEqual(Object.keys(files).sort(), ['PUBLISH.txt','image.png','manifest.json','metadata.json','model.glb','timeline.json']);
    assert.equal(files['image.png'].subarray(0,8).toString('hex'), '89504e470d0a1a0a');
    assert(first.equals(files['model.glb']));
    assert.deepEqual(JSON.parse(files['timeline.json']), original);
    const metadata = JSON.parse(files['metadata.json']);
    assert.equal(metadata.name, 'Test <A>');
    assert.equal(metadata.image, 'image.png');
    assert.equal(metadata.animation_url, 'model.glb');
    for (const [name, hash] of Object.entries(JSON.parse(files['manifest.json']).sha256)) {
      assert.equal(createHash('sha256').update(files[name]).digest('hex'), hash);
    }
    console.log('NFT preview ZIP verified');
    await page.reload();
    await page.selectOption('#growth-mode', 'schematic');
    await page.selectOption('#form-preset', '2');
    await page.evaluate(() => localStorage.setItem('snowflakes.timeline.v1.1','{'));
    await page.click('#open-library');
    assert(await page.isDisabled('#download-model'));
    await page.click('#save-recipe button');
    assert.equal(await page.locator('#saved-recipes li').count(), 3);
    await page.locator('#saved-recipes li').filter({hasText:'Test <A>'}).getByText('Laden').click();
    assert.deepEqual(await recipe(), original);
    assert.equal(await page.evaluate(() => snowflakeTimeline.state.playing), false);
    await page.click('#open-library');
    assert(first.equals(await exportModel()), 'Replayed model differs');
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:'/private/tmp/snow-library.png'});
    assert(await page.evaluate(() => document.querySelector('#library').scrollWidth <= document.querySelector('#library').clientWidth));
    while (await page.locator('#saved-recipes li').count()) {
      await page.getByText('Löschen',{exact:true}).first().click();
    }
    await page.click('#library form[method] button');
    await page.screenshot({path:'/private/tmp/snow-studio.png'});
    await page.click('#play');
    await page.waitForFunction(() => snowflakeTimeline.time > 5);
    await page.click('#open-library');
    assert.equal(await page.evaluate(() => snowflakeTimeline.state.playing), false);
    await exportModel();
    assert.equal(Number(await page.getAttribute('#gpu-stage','data-time')), (await recipe()).time);
    await page.evaluate(() => Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage disabled', 'SecurityError'); }
    }));
    await page.click('#save-recipe button');
    assert.match(await page.textContent('#save-status'), /fehlgeschlagen/);
    assert.deepEqual(errors, []);
    console.log('Passed');
  } finally { await browser.close(); }
})();
