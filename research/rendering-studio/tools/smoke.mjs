import { openBrowser, gpuInfo } from './browser.mjs';
import { serve } from './serve.mjs';

const {server,url} = await serve();
const browser = await openBrowser(process.argv[2] ?? 'hardware');
try {
  const page = await browser.newPage();
  page.on('pageerror',e=>console.error('PAGE',e));
  page.on('requestfailed',e=>console.error('REQUEST', e.url(), e.failure()));
  page.on('response',e=>{if(e.status() >= 400)console.error('HTTP', e.status(),e.url());});
  console.log('http', (await page.goto(`${url}/?shape=circle&preset=glass&renderer=webgl`))?.status());
  console.log(await page.locator('#art').getAttribute('data-renderer'));
  console.log(JSON.stringify(await gpuInfo(browser,page)));
} finally { await browser.close(); server.close(); }
