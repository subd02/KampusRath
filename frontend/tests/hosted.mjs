import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import assert from 'node:assert/strict';

const folder = resolve(process.env.EXPORT_DIR || '.next-hosted');
const config = {
  ApiUrl: 'https://example.execute-api.eu-north-1.amazonaws.com/v1',
  Region: 'eu-north-1',
  UserPoolId: 'eu-north-1_LocalTest',
  UserPoolClientId: 'localtest',
};
const types = { '.jpg':'image/jpeg', '.webp':'image/webp', '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.txt': 'text/plain', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req,res)=>{
  let path = new URL(req.url,'http://localhost').pathname;
  if (path==='/campus.json') return res.end(JSON.stringify(config));
  if (path==='/') path='/board.html';
  if (!extname(path)) path+='.html';
  const file=resolve(folder,'.'+decodeURIComponent(path));
  try {
    assert.ok(file.startsWith(folder+sep));
    const content=await readFile(file);
    res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
    res.end(content);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
try {
  const page=await browser.newPage();
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  for(const path of ['/','/board','/find-group?mode=create','/my-trips']){
    await page.goto(base+path);
    await page.waitForURL('**/sign-in');
    await page.getByRole('button',{name:'Sign in'}).waitFor();
    assert.equal(await page.getByText('Demo mode').count(),0);
    assert.ok(await page.getByLabel('Password').isEnabled());
  }
  await page.getByText('Create a KIIT account').click();
  await page.getByRole('button',{name:'Send verification code'}).waitFor();
  await page.getByLabel('KIIT email').fill('sample@example.invalid');
  await page.getByLabel('Password').fill('InvalidExample1!');
  await page.getByRole('button',{name:'Send verification code'}).click();
  await page.getByText(/Personal email addresses are blocked/).waitFor();
  config.GoogleClientId = '123-test.apps.googleusercontent.com';
  await page.route('https://accounts.google.com/gsi/client', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.google = { accounts: { id: {
      initialize(options) { this.options = options; },
      renderButton(el) {
        const button = document.createElement('button');
        button.textContent = 'Continue with Google';
        button.onclick = () => {
          const claims = {email:'outsider@gmail.com', email_verified:true, aud:this.options.client_id,
            nonce:this.options.nonce, exp:Date.now()/1000+60};
          this.options.callback({credential:'test.'+btoa(JSON.stringify(claims))+'.test'});
        };
        el.append(button);
      }
    } } };`,
  }));
  for (const path of ['/sign-in','/sign-up','/verify']) {
    await page.goto(base + path);
    await page.getByRole('button',{name:'Continue with Google'}).click();
    await page.getByText(/Choose your university Google account/).waitFor();
    assert.equal(await page.getByLabel('Password').count(),0);
  }
  assert.deepEqual(errors,[]);
  console.log('Exported app requires login across all campus pages. Non-KIIT signup rejected.');
} finally {
  await browser.close();
  server.close();
}
