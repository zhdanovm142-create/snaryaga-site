import { spawn } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';

const argv = process.argv.slice(2);
const value = (flag, fallback) => argv.includes(flag) ? argv[argv.indexOf(flag)+1] : fallback;
const out = resolve(value('--output', process.env.AUDIT_REPORT_DIR || 'reports/site-audit'));
const staticDir = resolve(value('--static-dir', process.env.AUDIT_STATIC_DIR || 'static-build'));
const liveUrl = value('--url', JSON.parse(readFileSync('audit.config.json','utf8')).siteUrl);
mkdirSync(out, { recursive: true });
const stages = [];
async function run(name, command, args, enabled=true) {
  if (!enabled) { stages.push({name,status:'not_run'}); return; }
  const artifact={catalog:'catalog.json',static:'static.json',live:'live.json',browser:'results.json',performance:'performance.json'}[name];
  if(artifact)rmSync(join(out,artifact),{force:true});
  const started = Date.now();
  console.log(`\n[${name}] ${command} ${args.join(' ')}`);
  const status = await new Promise(resolveDone => {
    const process = spawn(command,args,{stdio:'inherit',env:{...globalThis.process.env,AUDIT_REPORT_DIR:out,AUDIT_STATIC_DIR:staticDir}});
    process.on('error', error => resolveDone({code:null,error:error.message}));
    process.on('exit',(code,signal)=>resolveDone({code,signal}));
  });
  const missing=artifact&&!existsSync(join(out,artifact));
  stages.push({name,status:missing?'blocked':status.code===0?'passed':status.code===1?(['catalog','static','live'].includes(name)?'findings':'failed'):'blocked',...status,missingArtifact:!!missing,durationMs:Date.now()-started});
}
await run('catalog','node',['scripts/audit-catalog.mjs']);
await run('static','python3',['scripts/audit-site.py','--static-dir',staticDir,'--output',out]);
await run('live','python3',['scripts/audit-site.py','--url',liveUrl,'--output',out],argv.includes('--live'));
await run('browser','npm',['--prefix','tools/site-audit','run','test'],argv.includes('--ui'));
await run('performance','npm',['--prefix','tools/site-audit','run','performance'],argv.includes('--lighthouse'));
let commit = 'unknown';
try { commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(); } catch {}
const reports = ['catalog','static',...(argv.includes('--live')?['live']:[])].map(name=>{
  const file=join(out,`${name}.json`);
  return existsSync(file)?{name,...JSON.parse(readFileSync(file,'utf8'))}:{name,findings:[],error:'No report produced'};
});
const rows = reports.flatMap(r=>(r.findings||[]).map(f=>({scope:r.name,...f})));
const config=JSON.parse(readFileSync('audit.config.json','utf8'));
const extra=name=>existsSync(join(out,name))?JSON.parse(readFileSync(join(out,name),'utf8')):null;
const browser=argv.includes('--ui')?extra('results.json'):null;
const performance=argv.includes('--lighthouse')?extra('performance.json'):null;
const staticReport=reports.find(r=>r.name==='static');const liveReport=reports.find(r=>r.name==='live');
const htmlParity=liveReport?.pages?.map(p=>({url:p.url,matchesSnapshot:staticReport?.pages?.find(s=>new URL(s.url).pathname===new URL(p.url).pathname)?.sha256===p.sha256}));
const runReport={generatedAt:new Date().toISOString(),commit,staticDir,liveUrl,stages,htmlParity,browser:browser?.stats||null,performance:performance?.results||null,counts:{errors:rows.filter(r=>r.severity==='error').length,warnings:rows.filter(r=>r.severity==='warning').length},manualReview:config.manualReview};
writeFileSync(join(out,'run.json'),JSON.stringify(runReport,null,2));
const clean=s=>String(s??'').replaceAll('|','\\|').replaceAll('\n',' ');
const evidence=v=>typeof v==='string'?v:JSON.stringify(v);
const markdown=[`# СНАРЯГА36 — аудит сайта`, ``, `Дата UTC: ${runReport.generatedAt}`, ``, `Исходный commit: ${commit}`,``, `Проверенная статика: ${staticDir}`,``, `Live: ${liveUrl}`,``, `Ошибок: ${runReport.counts.errors}. Предупреждений: ${runReport.counts.warnings}.`, ``, `## Выполненные этапы`, ``, `| Этап | Результат |`, `|---|---|`,...stages.map(s=>`| ${s.name} | ${s.status} |`),``, `not_run означает «не проверено». Findings означает завершённую проверку с обнаруженными проблемами. failed означает непройденные UI/скоростные проверки; blocked означает, что инструмент не завершился.`, ``, `## Находки`, ``, `| Область | Уровень | Проблема | Доказательство | Исправление |`, `|---|---|---|---|---|`, ...rows.map(r=>`| ${r.scope} | ${r.severity} | ${clean(r.title)} | ${clean(evidence(r.evidence))} | ${clean(r.fix)} |`),``, `## Проверки, требующие отдельного подтверждения`, ``, ...config.manualReview.map(v=>`- ${v}`),``, `## Границы результата`, ``, `HTTP-аудит проверяет исходный HTML и ограниченный набор внутренних URL. Он не исполняет JavaScript, не подтверждает доставку заявок, позиции в поиске и реальные Core Web Vitals. Полные наблюдения — в catalog.json, static.json и live.json. UI — playwright-report/, results.json. Скорость — performance.json и lighthouse/.`,``].join('\n');
writeFileSync(join(out,'REPORT.md'),markdown);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
writeFileSync(join(out,'REPORT.html'),`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Аудит СНАРЯГА36</title><style>body{font:16px/1.6 system-ui;max-width:1300px;margin:32px auto;padding:0 20px;color:#172018}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bdc8bf;padding:10px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eaf0e9}.error{background:#ffe5e2}.warning{background:#fff6d9}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>Аудит СНАРЯГА36</h1><p>${esc(runReport.generatedAt)} · ${esc(commit)}</p><p>Ошибок: ${runReport.counts.errors}; предупреждений: ${runReport.counts.warnings}.</p><h2>Этапы</h2><ul>${stages.map(s=>`<li>${esc(s.name)}: ${esc(s.status)}</li>`).join('')}</ul><p>not_run = не проверено; findings = проверено, есть проблемы; failed = UI/скоростная проверка не пройдена; blocked = инструмент не завершён.</p><h2>Результаты</h2><table><tr><th>Область</th><th>Проблема</th><th>Доказательство</th><th>Что исправить</th></tr>${rows.map(r=>`<tr class="${r.severity}"><td>${esc(r.scope)}<br>${esc(r.severity)}</td><td>${esc(r.title)}</td><td><pre>${esc(evidence(r.evidence))}</pre></td><td>${esc(r.fix)}</td></tr>`).join('')}</table><h2>Остаётся подтвердить</h2><ul>${config.manualReview.map(v=>`<li>${esc(v)}</li>`).join('')}</ul><p>JSON-отчёты содержат URL, ответы и границы обхода. Доставка заявок, индексирование и полевые Core Web Vitals этим отчётом не подтверждены.</p></html>`);
console.log(`\nReport: ${join(out,'REPORT.html')}`);
process.exitCode=stages.some(s=>['findings','failed','blocked'].includes(s.status))?1:0;
