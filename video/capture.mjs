// Capture the video frame-exact: every scene is a pure function of time,
// so each frame is rendered by setting t and screenshotting. Node 22 stdlib.
// Usage: node capture.mjs  (writes video/frames/f####.jpg, 810 frames, 30 fps)
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';

const ROOT = '/home/hatch/workspace/makefun/post-x-the-agent-builds-a-game-from-20261201-0800';
const FRAMES = join(ROOT, 'video', 'frames');
const CHROME = '/home/hatch/.cache/puppeteer/chrome-headless-shell/linux-131.0.6778.204/chrome-headless-shell-linux64/chrome-headless-shell';
const PORT = 9337;
const FPS = 30;

// Timeline (seconds): hook 2.5, prompt 5.5, work 5.0, game 12.0, payoff 2.0 = 27 s.
const PLAN = [
  { kind: 'scene', name: 'hook', dur: 2.5, url: '/video/scenes.html' },
  { kind: 'scene', name: 'prompt', dur: 5.5, url: '/video/scenes.html' },
  { kind: 'scene', name: 'work', dur: 5.0, url: '/video/scenes.html' },
  { kind: 'game', name: 'game', dur: 12.0, url: '/game/game.html?demo=1' },
  { kind: 'scene', name: 'payoff', dur: 2.0, url: '/video/scenes.html' },
];

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  try {
    const p = join(ROOT, req.url.split('?')[0].replace(/^\//, '') || 'index.html');
    const data = await readFile(p);
    res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('nf');
  }
});
await new Promise((r) => server.listen(8124, '127.0.0.1', r));

rmSync(FRAMES, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });

const chrome = spawn(CHROME, [
  '--headless', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/home/hatch/tmp/chrome-profile-capture',
  '--window-size=1080,1920', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });

const errors = [];
let frameNo = 0;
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
    if (m.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION: ' + JSON.stringify(m.params.exceptionDetails).slice(0, 400));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('CONSOLE.ERROR: ' + JSON.stringify(m.params.args).slice(0, 300));
  };
  const send = (method, params = {}) => new Promise((res) => {
    const mid = ++id; pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });

  let currentUrl = null;
  for (const seg of PLAN) {
    if (seg.url !== currentUrl) {
      await send('Page.navigate', { url: 'http://127.0.0.1:8124' + seg.url });
      await new Promise((r) => setTimeout(r, 1200));
      currentUrl = seg.url;
    }
    const n = Math.round(seg.dur * FPS);
    for (let f = 0; f < n; f++) {
      const t = f / FPS;
      const expr = seg.kind === 'game'
        ? `window.__render(${t.toFixed(4)})`
        : `window.renderScene('${seg.name}', ${t.toFixed(4)})`;
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
      if (r.result?.exceptionDetails) throw new Error('eval failed at ' + seg.name + ' t=' + t + ': ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400));
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
      writeFileSync(join(FRAMES, 'f' + String(frameNo).padStart(4, '0') + '.jpg'), Buffer.from(shot.result.data, 'base64'));
      frameNo++;
      if (frameNo % 90 === 0) console.log('frames:', frameNo, '—', seg.name, 't=' + t.toFixed(2));
    }
    console.log('segment done:', seg.name, 'frames so far:', frameNo);
  }
  ws.close();
} finally {
  chrome.kill('SIGKILL');
  server.close();
}
console.log('TOTAL FRAMES:', frameNo, 'expected:', PLAN.reduce((a, s) => a + Math.round(s.dur * FPS), 0));
console.log('CONSOLE/JS ERRORS:', errors.length ? errors : 'none');
if (errors.length) process.exit(1);
process.exit(0);
