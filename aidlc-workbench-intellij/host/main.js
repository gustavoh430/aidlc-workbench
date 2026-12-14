'use strict';
// Processo Node que o plugin do IntelliJ inicia: carrega o src/extension.js da v2 com a API do VS Code imitada.
// Protocolo: uma mensagem JSON por linha. stdin = IntelliJ → Node; stdout = Node → IntelliJ; stderr = log.
const fs = require('fs');
const path = require('path');
const Module = require('module');
const readline = require('readline');
const { createVscode, Uri } = require('./vscode-shim');

// Nada além do protocolo pode sair no stdout.
const toErr = (...a) => process.stderr.write(`${a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}\n`);
console.log = toErr; console.info = toErr; console.warn = toErr; console.error = toErr; console.debug = toErr;

const listeners = [];
const pending = new Map();
let seq = 0;
const io = {
  send: (obj) => process.stdout.write(`${JSON.stringify(obj)}\n`),
  request: (obj) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); io.send(Object.assign({ id }, obj)); }),
  on: (fn) => listeners.push(fn),
};

/** globalState do VS Code → um arquivo JSON, gravado de forma atômica. */
function fileState(file) {
  let data = {};
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { data = {}; }
  return {
    get: (k, d) => (k in data ? data[k] : d),
    keys: () => Object.keys(data),
    update: async (k, v) => {
      if (v === undefined) delete data[k]; else data[k] = v;
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data));
      fs.renameSync(tmp, file);
    },
  };
}

let ext = null;
async function start(init) {
  const vscode = createVscode(io);
  const load = Module._load;
  Module._load = function (request, ...rest) { return request === 'vscode' ? vscode : load.call(this, request, ...rest); };
  fs.mkdirSync(init.storageDir, { recursive: true });
  if (Array.isArray(init.folders)) listeners.forEach((f) => f({ t: 'context', folders: init.folders }));
  ext = require(path.join(init.extDir, 'src', 'extension.js'));
  const context = {
    extensionUri: Uri.file(init.extDir),
    extensionPath: init.extDir,
    globalStorageUri: Uri.file(path.join(init.storageDir, 'global')),
    globalState: fileState(path.join(init.storageDir, 'state.json')),
    subscriptions: [],
  };
  await ext.activate(context);
  io.send({ t: 'ready', node: process.version });
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  let m;
  try { m = JSON.parse(line); } catch (e) { toErr('linha inválida do IntelliJ:', line.slice(0, 200)); return; }
  if (m.t === 'init') { start(m).catch((e) => { io.send({ t: 'fatal', message: e.stack || String(e) }); }); return; }
  if (m.t === 'reply') { const r = pending.get(m.id); pending.delete(m.id); if (r) r(m.value); return; }
  for (const f of listeners) { try { f(m); } catch (e) { toErr('erro ao tratar', m.t, e.stack || e); } }
});
rl.on('close', () => { try { if (ext) ext.deactivate(); } finally { process.exit(0); } });
process.on('unhandledRejection', (e) => toErr('promessa rejeitada:', e && e.stack ? e.stack : e));
