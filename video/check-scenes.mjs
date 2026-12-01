// Visual check: screenshot each video scene at a mid-time. Node 22 stdlib.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';

const ROOT = '/home/hatch/workspace/makefun/post-x-the-agent-builds-a-game-from-20261201-0800';
const OUT = join(ROOT, 'video');
const CHROME = '/home/hatch/.cache/puppeteer/chrome-headless-shell/linux-131.0.6778.204/chrome-headless-shell-linux64/chrome-headless-shell';
const PORT = 9338;

const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer(async (req, res) => {
  try {
    const p = join(ROOT, req.url.split('?')[0].replace(/^\//, '') || 'index.html');
    const data = await readFile(p);
    res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(8125, '127.0.0.1', r));

const chrome = spawn(CHROME, ['--headless', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${PORT}`, '--user-data-dir=/home/hatch/tmp/chrome-profile-scenes',
  '--window-size=1080,1920', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const errors = [];
try {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) break; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 400));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(JSON.stringify(m.params.args).slice(0, 300));
  };
  const send = (method, params = {}) => new Promise((res) => {
    const mid = ++id; pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:8125/video/scenes.html' });
  await new Promise((r) => setTimeout(r, 1200));
  for (const [name, t] of [['hook', 2.0], ['prompt', 5.2], ['work', 4.6], ['payoff', 1.5]]) {
    const r = await send('Runtime.evaluate', { expression: `window.renderScene('${name}', ${t})`, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(name + ' eval failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    await new Promise((r2) => setTimeout(r2, 150));
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    writeFileSync(join(OUT, `check-scene-${name}.jpg`), Buffer.from(shot.result.data, 'base64'));
    console.log('scene', name, '@t=' + t, 'ok');
  }
  ws.close();
} finally { chrome.kill('SIGKILL'); server.close(); }
console.log('ERRORS:', errors.length ? errors : 'none');
process.exit(errors.length ? 1 : 0);
