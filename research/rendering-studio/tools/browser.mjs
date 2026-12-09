import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const playwright = require(process.env.STUDIO_PLAYWRIGHT || 'playwright');
export const playwrightVersion = require(process.env.STUDIO_PLAYWRIGHT ? `${process.env.STUDIO_PLAYWRIGHT}/package.json` : 'playwright/package.json').version;
export const profiles = {
  hardware: { type:'chromium', channel:'chromium', args:['--enable-gpu','--use-angle=d3d11','--disable-software-rasterizer'] },
  preferred: { type:'chromium', channel:'chromium', args:['--enable-gpu','--use-angle=d3d11','--disable-software-rasterizer','--force-high-performance-gpu'] },
  software: { type:'chromium', channel:'chromium', args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'] },
  webkit: { type:'webkit' },
};
export async function openBrowser(profile) {
  const {type,...options} = profiles[profile];
  return playwright[type].launch({...options,headless:true});
}
export async function gpuInfo(browser,page) {
  const identity = await page.evaluate(()=>{
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl');
    if (!gl) return null;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const value = { vendor:gl.getParameter(debug?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR), renderer:gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) };
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return value;
  });
  if (browser.browserType().name() !== 'chromium') return {webgl:identity};
  const cdp = await browser.newBrowserCDPSession();
  try {
    const {gpu} = await cdp.send('SystemInfo.getInfo');
    return {webgl:identity,devices:gpu.devices,featureStatus:gpu.featureStatus};
  } finally { await cdp.detach(); }
}
