import { chromium } from 'playwright';
import assert from 'node:assert/strict';

for (const fallback of [false, true]) {
  const browser = await chromium.launch({
    executablePath:process.env.CHROME_PATH || undefined,
    args:[fallback ? '--disable-webgl' : '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({
      viewport:fallback ? {width:390,height:844} : {width:1366,height:920},
      permissions:['geolocation'], geolocation:{latitude:20.35341,longitude:85.81950},
      reducedMotion:'reduce',
    });
    page.setDefaultTimeout(20000);
    page.on('pageerror',e=>console.log(e.message));
    await page.goto((process.env.BASE_URL || 'http://127.0.0.1:3000') + '/find-group');
    const btn = name => page.getByRole('button',{name,exact:true});
    const picker = page.getByLabel('Pickup point');
    const map = page.locator('.map');
    const readout = page.locator('.pinReadout');
    await btn('All campuses').waitFor();
    await map.scrollIntoViewIfNeeded();
    assert.equal(await page.locator('.mapStop').count(),8);
    const pin = page.locator(fallback ? '.rasterPin' : '.pickupPin');
    await pin.waitFor();
    await btn('All campuses').click();
    await btn('KIIT Campus 1').click();
    assert.equal(await picker.inputValue(),'C1');
    await picker.selectOption('C6');
    await readout.getByText('KIIT Campus 6').waitFor();
    await btn('Use my location').click();
    await readout.getByText('20.35341, 85.81950').waitFor();
    await btn('Reset').click();
    await readout.getByText('20.35338, 85.81939').waitFor();
    await btn('Center on pickup').click();
    await map.scrollIntoViewIfNeeded();
    const box = await map.boundingBox();
    const center = {x:box.x+box.width/2,y:box.y+box.height/2};
    await page.mouse.click(center.x+37,center.y+27);
    await btn('Reset').waitFor();
    const before = await readout.innerText();
    const pos = await pin.boundingBox();
    await page.mouse.move(pos.x+pos.width/2,pos.y+pos.height/2);
    await page.mouse.down();
    await page.mouse.move(center.x-46,center.y+9,{steps:12});
    await page.mouse.up();
    await page.waitForFunction(old=>document.querySelector('.pinReadout').innerText!==old,before);
    const coords = (await readout.innerText()).match(/20\.\d+, 85\.\d+/)[0];
    await page.context().setGeolocation({latitude:20.2,longitude:85.6});
    await btn('Use my location').click();
    await page.getByText(/Outside the pickup area/).waitFor({timeout:12000}).catch(async err=>{
      console.log(await page.locator('.mapSection').innerText());throw err;
    });
    assert.ok((await readout.innerText()).includes(coords));
    await btn('Find Group').click();
    await page.locator('.trip summary').first().click();
    await page.getByText('Your pin · '+coords).waitFor();
    await page.getByRole('link',{name:'Departure Board'}).click();
    await btn('Join ride').first().click();
    await page.getByText('Adjust pickup on map').click();
    await page.locator('dialog .mapStop').first().waitFor({state:'attached'});
    console.log(fallback ? 'Raster mobile passed' : 'MapLibre desktop passed');
  } finally { await browser.close(); }
}
