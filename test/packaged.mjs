// node test/packaged.mjs <path to Mapmania.exe>: opens the packaged app and plays a little of it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mapmania-pkg-'));
const app = spawn(process.argv[2], ['--remote-debugging-port=9347', '--user-data-dir=' + dir], { stdio: 'ignore' });
const done = (ok, info) => { console.log('packaged', ok ? 'PASS' : 'FAIL', info); app.kill(); process.exit(ok ? 0 : 1); };
let page;
for (let i = 0; i < 200 && !page; i++) {
  await sleep(300);
  try { page = (await (await fetch('http://127.0.0.1:9347/json')).json()).find((t) => t.type === 'page' && t.url.includes('index.html')); } catch {}
}
if (!page) done(false, 'no window');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
const waiting = new Map(), problems = [];
let id = 0;
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) waiting.get(d.id)(d.result);
  else if (d.method === 'Runtime.exceptionThrown') problems.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
  else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') problems.push(d.params.entry.text + ' ' + (d.params.entry.url ?? ''));
};
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true }); if (r.exceptionDetails) problems.push(r.exceptionDetails.exception.description); return r.result.value; };
await send('Runtime.enable');
await send('Log.enable');
for (let i = 0; i < 30 && !(await js('document.querySelectorAll(".games .game").length')); i++) await sleep(200);
await js(`localStorage.setItem('mapmania-settings', JSON.stringify({ countdown: false }))`);
await send('Page.reload');
await sleep(1500);
for (let i = 0; i < 30 && !(await js('document.querySelectorAll(".games .game").length')); i++) await sleep(200);
const click = (t) => js(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('${t}')).click()`);
const info = { homeAfterMs: await js('Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1)'), scriptMs: await js('Math.round(performance.timing.domContentLoadedEventEnd - performance.timing.responseEnd)'), games: await js('document.querySelectorAll(".games .game").length') };
if (info.games) {
  await click("Sort It"); await click("Start"); await sleep(200); if (!(await js("document.querySelectorAll(\".sort li\").length >= 5"))) problems.push("Sort It is empty"); await click("Quit");
  await click('Flag Check'); await click('Start'); await sleep(500);
  info.flag = await js('document.querySelector(".flag").naturalWidth > 0');
  await click('Quit'); await click('Map Quiz'); await click('Start'); await sleep(300);
  info.globe = await js('document.querySelector("canvas").width > 0');
}
done(info.games === 19 && info.flag && info.globe && !problems.length, JSON.stringify({ ...info, problems }));
