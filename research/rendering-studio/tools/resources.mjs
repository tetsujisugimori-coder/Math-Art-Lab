import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { gpuInfo, openBrowser, playwrightVersion } from './browser.mjs';
import { serve } from './serve.mjs';

const exec = promisify(execFile);
const {server,url} = await serve();
const output = process.argv[2];
const rows=[];
const nvidia = async()=>{
  try {
    const {stdout} = await exec('nvidia-smi',['--query-gpu=name,driver_version,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw','--format=csv,noheader,nounits'],{timeout:5000,windowsHide:true});
    return stdout.trim().split(',').map(x=>x.trim());
  } catch { return 'NOT_MEASURED'; }
};
async function sample(cdp) {
  const {processInfo} = await cdp.send('SystemInfo.getProcessInfo');
  const ids=processInfo.map(p=>p.id).filter(id=>Number.isInteger(id)&&id>0).join(',');
  let memory='NOT_MEASURED';
  try {
    const cmd=`Get-Process -Id ${ids} -ErrorAction SilentlyContinue | Select-Object Id,WorkingSet64,PrivateMemorySize64 | ConvertTo-Json -Compress`;
    const {stdout}=await exec('powershell.exe',['-NoProfile','-Command',cmd],{timeout:5000,windowsHide:true});
    memory=JSON.parse(stdout);
  } catch { /* CPU time and GPU remain observable. */ }
  return {sampleAtMs:Date.now(),processInfo,memory,nvidia:await nvidia()};
}
try {
  for (const mode of ['hardware','preferred','software']) {
    const browser=await openBrowser(mode);
    try {
      const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
      const cdp=await browser.newBrowserCDPSession();
      await page.goto(`${url}/?shape=circle&preset=glass&renderer=webgl`);
      await page.waitForSelector('#art[data-renderer=webgl]');
      const identity=await gpuInfo(browser,page);
      await page.locator('#play').click();
      for (let i=0;i<3;i++) {
        const begin=await sample(cdp);
        await page.waitForTimeout(2400);
        const end=await sample(cdp);
        const cpuSeconds = end.processInfo.reduce((sum,v)=>sum + Math.max(0,v.cpuTime - (begin.processInfo.find(p=>p.id===v.id)?.cpuTime ?? v.cpuTime)),0);
        rows.push({mode,i,profile:identity.webgl,playwright:playwrightVersion,browser:browser.version(),
          cpuPercentMachineCapacity:100*cpuSeconds/((end.sampleAtMs-begin.sampleAtMs)/1000)/cpus().length,
          nvidiaFields:['name','driver','utilizationPercent','memoryUsedMiB','memoryTotalMiB','temperatureC','powerW'],
          nvidiaScope:'whole PC; foreground long-run and render work may overlap',begin,end});
      }
      await cdp.detach();
    } catch(error) {rows.push({mode,status:'NOT_MEASURED',error:error.message});}
    finally { await browser.close(); }
  }
} finally { server.close(); await writeFile(output,JSON.stringify(rows,null,2)+'\n'); }
