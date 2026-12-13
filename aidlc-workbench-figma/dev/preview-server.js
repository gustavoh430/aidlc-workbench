'use strict';
// Prévia das webviews fora do VS Code (só para desenvolvimento): http://localhost:5179
// Usa o mesmo Engine do host; o estado fica em memória e some ao parar o servidor.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Engine } = require('../src/engine');

const PORT = Number(process.env.PORT || 5179);
const MEDIA = path.join(__dirname, '..', 'media');
let stored;
const clients = new Map(); // id -> { res, kind }
const teamsLog = [];

function sse(filter, msg) {
  for (const c of clients.values()) if (!filter || filter(c)) c.res.write(`data: ${JSON.stringify(msg)}\n\n`);
}

const { Repo } = require('../src/git/repo');
const REPO = process.env.AIDLC_REPO ? new Repo(path.resolve(process.env.AIDLC_REPO), { managed: true }) : null;
const engine = new Engine({
  repo: REPO,
  requireRepo: !!REPO,
  managed: true,
  onRemote: (lines) => console.log(`[equipe] ${lines.join(' | ')}`),
  load: () => stored,
  save: async (s) => { stored = JSON.parse(JSON.stringify(s)); },
  onState: (view, revision, requestId, result) => sse(null, { type: 'state', view, revision, requestId: requestId || null, result: result || null }),
  onProgress: (m) => sse(null, m),
  onNotices: (evs, st) => evs.forEach((e) => { const line = `[Teams simulado → ${st.workspace.channel}] ${e.text}`; teamsLog.push(line); console.log(line); }),
  onEffect: (ef) => { if (ef.type === 'doc.open') console.log(`[abrir documento não salvo] ${ef.title}`); },
});

const shim = (kind) => `
(function(){
  const id = Math.random().toString(36).slice(2);
  const key = 'aidlc-preview-${kind}';
  window.acquireVsCodeApi = () => ({
    postMessage: (msg) => fetch('/msg', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client: id, msg }) }),
    getState: () => { try { return JSON.parse(sessionStorage.getItem(key)); } catch (e) { return null; } },
    setState: (s) => sessionStorage.setItem(key, JSON.stringify(s)),
  });
  const es = new EventSource('/events?client=' + id + '&kind=${kind}');
  es.onmessage = (e) => window.postMessage(JSON.parse(e.data), '*');
})();`;

const page = (kind) => `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><link rel="stylesheet" href="/media/styles.css"><title>${kind}</title></head>
<body class="${kind}"><div id="app"></div><div id="toast" role="status" aria-live="polite"></div><div id="sr" class="sr-only" aria-live="polite"></div>
<script>${shim(kind)}</script><script src="/media/ui.js"></script><script src="/media/${kind}.js"></script></body></html>`;

const index = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>AI-DLC Workbench v2 · prévia</title>
<style>body{margin:0;display:flex;height:100vh;background:#020617;font-family:system-ui}iframe{border:0;height:100vh}#s{width:360px;border-right:1px solid #334155}#p{flex:1}</style></head>
<body><iframe id="s" src="/sidebar" title="Sidebar"></iframe><iframe id="p" src="/panel" title="Painel"></iframe></body></html>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === '/') return send(res, 200, 'text/html', index);
  if (url.pathname === '/sidebar' || url.pathname === '/panel') return send(res, 200, 'text/html', page(url.pathname.slice(1)));
  if (url.pathname === '/teams') return send(res, 200, 'text/plain; charset=utf-8', teamsLog.join('\n'));
  if (url.pathname.startsWith('/media/')) {
    const rel = url.pathname.slice('/media/'.length);
    const file = path.join(MEDIA, /^fonts\/[\w.-]+$/.test(rel) ? rel : path.basename(rel));
    if (!file.startsWith(MEDIA + path.sep) || !fs.existsSync(file)) return send(res, 404, 'text/plain', 'not found');
    const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.woff2') ? 'font/woff2' : 'text/javascript';
    return send(res, 200, type, fs.readFileSync(file));
  }
  if (url.pathname === '/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    const id = url.searchParams.get('client');
    clients.set(id, { res, kind: url.searchParams.get('kind') });
    req.on('close', () => clients.delete(id));
    return undefined;
  }
  if (url.pathname === '/msg' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', async () => {
      send(res, 204, 'text/plain', '');
      const { client, msg } = JSON.parse(body || '{}');
      if (msg.type === 'ui') {
        if (msg.command === 'openPanel') sse((c) => c.kind === 'panel', { type: 'navigate', screen: msg.screen, params: msg.params || null });
        if (msg.command === 'openSidebar') sse((c) => c.kind === 'sidebar', { type: 'navigate', screen: msg.screen, params: msg.params || null });
        return;
      }
      if (msg.action === 'reset') msg.stateRevision = engine.revision; // no VS Code há um modal nativo antes
      const r = await engine.handle(msg);
      if (!r.ok) sse((c) => clients.get(client) === c, r.error);
    });
    return undefined;
  }
  return send(res, 404, 'text/plain', 'not found');
});

function send(res, code, type, body) { res.writeHead(code, { 'content-type': type }); res.end(body); }

engine.init().then(() => engine.autoConnect()).then(() => server.listen(PORT, () => console.log(`Prévia em http://localhost:${PORT}`)));
