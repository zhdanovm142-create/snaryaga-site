import { defineConfig, devices } from '@playwright/test';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const out=resolve(root,process.env.AUDIT_REPORT_DIR||'reports/site-audit');
const external=process.env.AUDIT_BASE_URL;
export default defineConfig({
  testDir:'./specs', fullyParallel:true, forbidOnly:!!process.env.CI,
  retries:0, workers:process.env.CI?2:undefined, timeout:45000,globalTimeout:18*60*1000,
  outputDir:resolve(out,'test-results'),
  reporter:[['list'],['html',{outputFolder:resolve(out,'playwright-report'),open:'never'}],['json',{outputFile:resolve(out,'results.json')}]],
  use:{baseURL:external||'http://127.0.0.1:4173',trace:process.env.AUDIT_TRACE==='1'?'retain-on-failure':'off',screenshot:'only-on-failure',video:'off'},
  webServer:external?undefined:{command:`python3 -m http.server 4173 --bind 127.0.0.1 --directory "${resolve(root,process.env.AUDIT_STATIC_DIR||'static-build')}"`,url:'http://127.0.0.1:4173',reuseExistingServer:!process.env.CI,timeout:15000},
  projects:[
    {name:'small-320',use:{...devices['Pixel 5'],viewport:{width:320,height:740}}},
    {name:'android-393',use:{...devices['Pixel 5']}},
    {name:'iphone-390',use:{...devices['iPhone 13']}},
    {name:'tablet-768',use:{...devices['iPad Mini'],viewport:{width:768,height:1024}}},
    {name:'desktop-1366',use:{...devices['Desktop Chrome'],viewport:{width:1366,height:900}}},
    {name:'firefox-1440',use:{...devices['Desktop Firefox'],viewport:{width:1440,height:900}}}
  ]
});
