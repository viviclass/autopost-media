'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

// 輕量 .env 讀取（不用額外套件）
try {
  for (const l of fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split('\n')) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch {}

const orch = require('./orchestrator');
const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
const body = req => new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { r(JSON.parse(d || '{}')); } catch { r({}); } }); });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      res.write(`data: ${JSON.stringify({ type: 'snapshot', ...orch.snapshot() })}\n\n`);
      orch.clients.add(res); req.on('close', () => orch.clients.delete(res));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, orch.snapshot());
    if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
      const b = await body(req);
      switch (url.pathname) {
        case '/api/run': if (!b.brief?.trim()) return json(res, 400, { error: '請先輸入主題或參考內容' }); return json(res, 200, { run: orch.start(b.brief.trim(), b.mode) });
        case '/api/approve': orch.approve(b.note); return json(res, 200, { ok: true });
        case '/api/retry': orch.retry(b.index); return json(res, 200, { ok: true });
        case '/api/mode': orch.setMode(b.mode); return json(res, 200, { ok: true });
        case '/api/chat': return json(res, 200, { text: await orch.chat(b.agent, String(b.message || '').slice(0, 4000)) });
      }
    }
    // 靜態檔
    let p = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!p.startsWith(PUBLIC) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch (e) { json(res, 400, { error: e.message }); }
});

const PORT = process.env.PORT || 3000;
if (require.main === module) server.listen(PORT, () => console.log(`ViVi AI Creator Studio: http://localhost:${PORT}  (${orch.state.llm === 'live' ? 'Claude 連線模式' : '示範模式，未設定 API Key'})`));
module.exports = server;
