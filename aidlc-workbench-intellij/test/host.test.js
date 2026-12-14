'use strict';
// Testa o processo Node do plugin como o IntelliJ o usa: linhas JSON no stdin/stdout.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { inlineHtml, ideText } = require('../host/vscode-shim');

const EXT = path.resolve(__dirname, '..', '..', 'aidlc-workbench-figma');

function startHost(storageDir) {
  const p = spawn(process.execPath, [path.join(__dirname, '..', 'host', 'main.js')], { stdio: ['pipe', 'pipe', 'pipe'] });
  const got = [];
  const waiters = [];
  let buf = '';
  p.stdout.on('data', (c) => {
    buf += c;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      const m = JSON.parse(line); // falha o teste se algo além do protocolo sair no stdout
      got.push(m);
      for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); }
    }
  });
  const send = (m) => p.stdin.write(`${JSON.stringify(m)}\n`);
  const wait = (pred, ms = 8000) => {
    const hit = got.find(pred);
    if (hit) return Promise.resolve(hit);
    return new Promise((resolve, reject) => { const w = { pred, resolve }; waiters.push(w); setTimeout(() => reject(new Error(`tempo esgotado; últimas mensagens: ${got.slice(-5).map((m) => JSON.stringify(m).slice(0, 160)).join(' | ')}`)), ms); });
  };
  send({ t: 'init', extDir: EXT, storageDir, folders: [storageDir] });
  return { p, got, send, wait, stop: () => new Promise((r) => { p.on('exit', r); p.stdin.end(); }) };
}

test('inlineHtml embute CSS, fontes e scripts e reserva o lugar da ponte', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aidlc-ij-'));
  fs.mkdirSync(path.join(dir, 'fonts'));
  fs.writeFileSync(path.join(dir, 'fonts', 'f.woff2'), Buffer.from([1, 2, 3]));
  fs.writeFileSync(path.join(dir, 's.css'), '@font-face{src:url("fonts/f.woff2")} a{background:url("data:x")}');
  fs.writeFileSync(path.join(dir, 'a.js'), 'const s="</script>"; const v="no VS Code";');
  const html = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-abc'"><link rel="stylesheet" href="aidlc-res:${dir}/s.css"><script nonce="abc" src="aidlc-res:${dir}/a.js"></script>`;
  const out = inlineHtml(html);
  assert.ok(!out.includes('aidlc-res:'));
  assert.ok(out.includes("font-src data:") && out.includes("style-src 'nonce-abc'"));
  assert.ok(out.includes('data:font/woff2;base64,AQID'));
  assert.ok(out.includes('/*AIDLC_BRIDGE*/'));
  assert.ok(out.includes('<\\/script>') && out.includes('no IntelliJ'));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('ideText troca os termos do VS Code', () => {
  assert.strictEqual(ideText('a pasta aberta no VS Code continua livre'), 'a pasta aberta no IntelliJ continua livre');
  assert.strictEqual(ideText('Clonar usa o Git do VS Code e as credenciais desta máquina'), 'Clonar usa o Git e as credenciais desta máquina');
});

test('host: a tela pede a página antes de a extensão terminar de ativar (caso real do IntelliJ)', async () => {
  const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'aidlc-ij-'));
  const h = startHost(storage);
  try {
    h.send({ t: 'resolveSidebar' }); // logo depois do init, sem esperar o ready
    const html = await h.wait((m) => m.t === 'html' && m.view === 'sidebar');
    assert.ok(html.html.includes('/*AIDLC_BRIDGE*/'));
  } finally {
    await h.stop();
    fs.rmSync(storage, { recursive: true, force: true });
  }
});

test('host: ativa a extensão v2, abre o cadastro, responde à webview e guarda o estado em arquivo', async () => {
  const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'aidlc-ij-'));
  const h = startHost(storage);
  try {
    const ready = await h.wait((m) => m.t === 'ready' || m.t === 'fatal');
    assert.strictEqual(ready.t, 'ready', ready.message);
    h.send({ t: 'resolveSidebar' });
    const html = await h.wait((m) => m.t === 'html' && m.view === 'sidebar');
    assert.ok(html.html.includes('/*AIDLC_BRIDGE*/') && !html.html.includes('aidlc-res:'));
    assert.ok(html.html.includes('data:font/woff2;base64,'), 'fontes embutidas');
    await h.wait((m) => m.t === 'openPanel'); // primeiro uso: abre o cadastro da squad
    const panelHtml = await h.wait((m) => m.t === 'html' && m.view === 'panel');
    assert.ok(panelHtml.html.includes('class="panel"'));
    h.send({ t: 'web', view: 'sidebar', msg: { requestId: 'init', action: 'ready', payload: {}, stateRevision: 0 } });
    const st = await h.wait((m) => m.t === 'post' && m.msg.type === 'state');
    assert.ok(st.msg.view && st.msg.revision >= 1);
    await h.wait((m) => m.t === 'status');
    assert.ok(fs.existsSync(path.join(storage, 'state.json')), 'estado salvo em arquivo');
    // comando vindo de uma ação do IntelliJ
    h.send({ t: 'cmd', id: 'aidlcFig.showTeamsLog' });
    await h.wait((m) => m.t === 'showLog' && /Teams/.test(m.channel));
    // aviso com botões: o host espera a resposta do IntelliJ
    h.send({ t: 'cmd', id: 'aidlcFig.reset' });
    const ask = await h.wait((m) => m.t === 'ask' && m.modal);
    assert.deepStrictEqual(ask.buttons, ['Restaurar']);
    h.send({ t: 'reply', id: ask.id, value: null });
  } finally {
    await h.stop();
    fs.rmSync(storage, { recursive: true, force: true });
  }
});

test('host: clona um remoto local no clone gerenciado e conecta pela webview', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aidlc-ij-'));
  const origin = path.join(tmp, 'origin.git');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  const storage = path.join(tmp, 'storage');
  // estado já cadastrado, apontando para o remoto local
  const { buildFixture } = require(path.join(EXT, 'src', 'core', 'fixture'));
  const s = buildFixture();
  s.workspace.repo = origin;
  s.workspace.setupCompletedAt = new Date().toISOString();
  fs.mkdirSync(storage, { recursive: true });
  fs.writeFileSync(path.join(storage, 'state.json'), JSON.stringify({ 'aidlcFig.state': s }));
  const h = startHost(storage);
  try {
    assert.strictEqual((await h.wait((m) => m.t === 'ready' || m.t === 'fatal')).t, 'ready');
    const ask = await h.wait((m) => m.t === 'ask' && m.buttons.includes('Clonar agora'));
    assert.ok(/IntelliJ/.test(ask.text) && !/VS Code/.test(ask.text));
    h.send({ t: 'reply', id: ask.id, value: 'Clonar agora' });
    await h.wait((m) => m.t === 'log' && /git clone: ok/.test(m.line), 20000);
    // remoto vazio: como no VS Code, a webview pede para criar a estrutura (repo.connect)
    await h.wait((m) => m.t === 'status' && m.icon === 'debug-disconnect', 20000);
    h.send({ t: 'resolveSidebar' });
    await h.wait((m) => m.t === 'html' && m.view === 'sidebar');
    h.send({ t: 'web', view: 'sidebar', msg: { requestId: 'c1', action: 'repo.connect', payload: {}, stateRevision: 0 } });
    await h.wait((m) => m.t === 'status' && m.icon === 'sync', 20000);
    const reposDir = path.join(storage, 'global', 'repos');
    const key = fs.readdirSync(reposDir)[0];
    assert.ok(fs.existsSync(path.join(reposDir, key, 'origin', '.aidlc')), 'estrutura .aidlc criada no clone');
  } finally {
    await h.stop();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
