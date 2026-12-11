import lighthouse from 'lighthouse';
import { launch } from 'chrome-launcher';
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const out=resolve(root,process.env.AUDIT_REPORT_DIR||'reports/site-audit');
const config=JSON.parse(readFileSync(resolve(root,'audit.config.json'),'utf8'));
mkdirSync(resolve(out,'lighthouse'),{recursive:true});
const base=process.env.AUDIT_BASE_URL||'http://127.0.0.1:4174';
const server=process.env.AUDIT_BASE_URL?null:spawn('python3',['-m','http.server','4174','--bind','127.0.0.1','--directory',resolve(root,process.env.AUDIT_STATIC_DIR||'static-build')],{stdio:'ignore'});
let chrome;
const results=[];
let executionError=null;
try{
  let ready=false;
  for(let i=0;i<40;i++){
    try{if((await fetch(base)).ok){ready=true;break;}}catch{}
    await new Promise(r=>setTimeout(r,250));
  }
  if(!ready)throw new Error('Static audit server did not start');
  chrome=await launch({chromePath:process.env.CHROME_PATH||chromium.executablePath(),chromeFlags:['--headless','--no-sandbox','--disable-dev-shm-usage']});
  for(const path of config.seeds) for(const mode of ['mobile','desktop']){
    const runs=[];
    for(let run=0;run<3;run++){
      const result=await lighthouse(new URL(path,base).href,{port:chrome.port,output:'json',logLevel:'error',onlyCategories:['performance','accessibility','best-practices','seo']},mode==='desktop'?{extends:'lighthouse:default',settings:{formFactor:'desktop',screenEmulation:{mobile:false,width:1366,height:900,deviceScaleFactor:1,disabled:false},throttling:{rttMs:40,throughputKbps:10240,cpuSlowdownMultiplier:1,requestLatencyMs:0,downloadThroughputKbps:0,uploadThroughputKbps:0}}}:undefined);
      if(!result?.lhr || result.lhr.runtimeError)throw new Error(result?.lhr.runtimeError?.message||'Lighthouse did not return a result');
      const key=`${path==='/'?'home':path.replaceAll('/','')}-${mode}-${run+1}`;
      writeFileSync(resolve(out,'lighthouse',key+'.json'),JSON.stringify(result.lhr,null,2));
      const score=id=>result.lhr.categories[id]?.score;
      runs.push({performance:score('performance'),accessibility:score('accessibility'),seo:score('seo'),lcp:result.lhr.audits['largest-contentful-paint'].numericValue,cls:result.lhr.audits['cumulative-layout-shift'].numericValue,tbt:result.lhr.audits['total-blocking-time'].numericValue});
    }
    const median=key=>runs.map(r=>r[key]).sort((a,b)=>a-b)[1];
    const measured=Object.fromEntries(Object.keys(runs[0]).map(k=>[k,median(k)]));
    const b=config.budgets;
    const passed=measured.performance>=b.lighthousePerformance&&measured.accessibility>=b.lighthouseAccessibility&&measured.seo>=b.lighthouseSeo&&measured.lcp<=b.labLcpMs&&measured.cls<=b.labCls&&measured.tbt<=b.labTbtMs;
    results.push({path,mode,runs,median:measured,passed});
    console.log(path,mode,JSON.stringify(measured),passed?'PASS':'BUDGET EXCEEDED');
  }
}catch(error){
  executionError=error.message; console.error(error);
}finally{
  await chrome?.kill(); server?.kill();
  writeFileSync(resolve(out,'performance.json'),JSON.stringify({generatedAt:new Date().toISOString(),source:process.env.AUDIT_BASE_URL?'explicit URL':'local static build',labOnly:true,INP:'not measured; obtain field p75 data',executionError,results},null,2));
}
process.exitCode=executionError?2:results.some(r=>!r.passed)?1:0;
