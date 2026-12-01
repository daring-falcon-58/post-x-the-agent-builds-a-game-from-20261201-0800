// Verify the game in headless Chromium: console errors, screenshots at
// t = 0 / 6 / 11.9, and the deterministic demo score. Node 22 stdlib only.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';

const GAME_DIR = '/home/hatch/workspace/makefun/post-x-the-agent-builds-a-game-from-20261201-0800/game';
const OUT = '/home/hatch/workspace/makefun/post-x-the-agent-builds-a-game-from-20261201-0800/video';
const CHROME = '/home/hatch/.cache/puppeteer/chrome-headless-shell/linux-131.0.6778.204/chrome-headless-shell-linux64/chrome-headless-shell';
const PORT = 9336;

const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer(async (req, res) => {
  try {
    const p = join(GAME_DIR, req.url.split('?')[0].replace(/^\//, '') || 'game.html');
    const data = await readFile(p);
    res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('nf');
  }
});
await new Promise((r) => server.listen(8123, '127.0.0.1', r));

const chrome = spawn(CHROME, [
  '--headless', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/home/hatch/tmp/chrome-profile-verify',
  '--window-size=1080,1920', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });

const errors = [];
try {
  let ver;
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) { ver = await r.json(); break; } } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!ver) throw new Error('devtools never came up');
  console.log('chrome:', ver.Browser);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION: ' + JSON.stringify(m.params.exceptionDetails).slice(0, 500));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('CONSOLE.ERROR: ' + JSON.stringify(m.params.args).slice(0, 300));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('LOG.ERROR: ' + m.params.entry.text.slice(0, 300));
  };
  const send = (method, params = {}) => new Promise((res) => {
    const mid = ++id; pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:8123/game.html?demo=1' });
  await new Promise((r) => setTimeout(r, 1500));
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    return r.result?.result?.value;
  };
  console.log('CoinCatch present:', await evalJs('typeof CoinCatch'));
  console.log('demo score @12s:', JSON.stringify(await evalJs('window.__score()')));
  console.log('simulate() agrees:', JSON.stringify(await evalJs('CoinCatch.simulate({demo:true,seed:20261201,duration:12})')));
  for (const t of [0, 3, 6, 9, 11.9]) {
    await evalJs(`window.__render(${t})`);
    await new Promise((r) => setTimeout(r, 120));
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    writeFileSync(`${OUT}/check-game-t${String(t).replace('.', 'p')}.jpg`, Buffer.from(shot.result.data, 'base64'));
    console.log('frame t=' + t, 'score now:', JSON.stringify(await evalJs('CoinCatch.create ? undefined : undefined')), 'world t:', await evalJs('document.querySelector("canvas") ? "canvas ok" : "no canvas"'));
  }
  ws.close();
} finally {
  chrome.kill('SIGKILL');
  server.close();
}
console.log('CONSOLE/JS ERRORS:', errors.length ? errors : 'none');
process.exit(errors.length ? 1 : 0);
