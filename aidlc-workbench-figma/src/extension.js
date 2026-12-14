'use strict';
const vscode = require('vscode');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Engine } = require('./engine');
const { Repo, cloneUrlOf, cloneKey, cloneInto, checkoutBranch } = require('./git/repo');
const { buildFixture } = require('./core/fixture');
const co = require('./core/collab');
const lc = require('./core/lifecycle');
const copilot = require('./copilot');
const pipeline = require('./pipeline');
const chat = require('./chat');

const STATE_KEY = 'aidlcFig.state';
const TEAMS_CHANNEL = 'AI-DLC · Teams (simulado)';
const ART_RE = /(?:^|[\\/])\.aidlc[\\/]demands[\\/]([^\\/]+)[\\/]artefatos[\\/]([^\\/]+)$/;

let engine;
let sidebarView = null;
let panel = null;
let teams;
let statusItem;
let extensionUri;
let pendingNavigate = null;
let storageDir = null;          // globalStorage da extensão: os clones gerenciados ficam em repos/<chave>/
let boundRepo = null;           // repositório da squad para o qual o engine está apontando
let cloning = false;
let gitLog;                     // canal de saída "AI-DLC · Git": passos do clone e erros
let runLog;                     // canal de saída "AI-DLC · Execução": passos do pipeline das fases
const host = { engine: null, focusedDemandId: null };
const saveReason = new Map();   // uri → motivo do último save
const editBase = new Map();     // uri → versão do artefato quando a edição começou
const warned = new Set();       // uri → já avisado de trava alheia
const locking = new Set();

function nonce() { return crypto.randomBytes(16).toString('base64').replace(/[^A-Za-z0-9]/g, ''); }

function html(webview, extUri, kind) {
  const n = nonce();
  const uri = (f) => webview.asWebviewUri(vscode.Uri.joinPath(extUri, 'media', f));
  const csp = [
    "default-src 'none'",
    `style-src ${webview.cspSource}`,
    `script-src 'nonce-${n}'`,
    `img-src ${webview.cspSource} data:`,
    `font-src ${webview.cspSource}`,
  ].join('; ');
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${uri('styles.css')}">
<title>AI-DLC Workbench</title>
</head>
<body class="${kind}">
<div id="app" aria-live="off"></div>
<div id="toast" role="status" aria-live="polite"></div>
<div id="sr" class="sr-only" aria-live="polite"></div>
<script nonce="${n}" src="${uri('ui.js')}"></script>
<script nonce="${n}" src="${uri(kind === 'sidebar' ? 'sidebar.js' : 'panel.js')}"></script>
</body>
</html>`;
}

function post(msg) {
  if (sidebarView) sidebarView.webview.postMessage(msg);
  if (panel) panel.webview.postMessage(msg);
}

function broadcastState(view, revision, requestId, result) {
  post({ type: 'state', view, revision, requestId: requestId || null, result: result || null });
  updateStatus();
  // O cadastro da squad mudou de repositório → aponta para o clone gerenciado dele (ou nenhum).
  const ws = engine && engine.state && engine.state.workspace;
  if (ws && ws.repo !== boundRepo) setTimeout(() => rebindRepo(), 0);
}

// ------------------------------------------------------------------ clone gerenciado (independe da pasta aberta)

function cloneParent(repo) { return path.join(storageDir, 'repos', cloneKey(repo)); }

/** Pasta do clone gerenciado do repositório, se já existir. */
function managedRoot(repo) {
  if (!repo || !storageDir) return null;
  const parent = cloneParent(repo);
  try {
    for (const e of fs.readdirSync(parent, { withFileTypes: true })) {
      if (e.isDirectory() && fs.existsSync(path.join(parent, e.name, '.git'))) return path.join(parent, e.name);
    }
  } catch (e) { /* ainda não clonado */ }
  return null;
}

function rebindRepo() {
  const ws = engine.state && engine.state.workspace;
  const repo = ws ? ws.repo : null;
  if (repo === boundRepo) return;
  boundRepo = repo;
  const root = managedRoot(repo);
  engine.setRepo(root ? new Repo(root, { managed: true }) : null);
  updateStatus();
  if (root) engine.autoConnect().then(updateStatus);
  else engine.handle({ requestId: 'host', action: 'repo.check', payload: {} });
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`sem resposta em ${Math.round(ms / 1000)} s`)), ms))]);
const AUTH_RE = /authentication|could not read username|terminal prompts disabled|permission denied|403|401|repository not found/i;

/**
 * 1) git direto, sem prompt (usa a credencial já salva: Keychain, gerenciador de credenciais, agente SSH);
 * 2) só se faltar credencial: API do Git do VS Code, que mostra o login do GitHub (com tempo limite).
 */
async function cloneManaged(url, parent) {
  const name = (url.replace(/[\\/]+$/, '').split(/[\\/:]/).pop() || 'repo').replace(/\.git$/, '') || 'repo';
  const dir = path.join(parent, name);
  gitLog.appendLine(`[${new Date().toLocaleTimeString('pt-BR')}] clonando ${url} em ${dir}`);
  const r = await cloneInto(url, dir);
  if (r.ok) { gitLog.appendLine('  git clone: ok'); return r; }
  gitLog.appendLine(`  git clone falhou: ${r.error}`);
  if (/^(\/|file:\/\/)/.test(url) || !AUTH_RE.test(r.error)) return r;
  try {
    const ext = vscode.extensions.getExtension('vscode.git');
    const api = ext && (ext.isActive ? ext.exports : await ext.activate()).getAPI(1);
    if (!api || typeof api.clone !== 'function') { gitLog.appendLine('  API de clone do Git do VS Code indisponível.'); return r; }
    gitLog.appendLine('  tentando pela API do Git do VS Code (login do GitHub)…');
    fs.mkdirSync(parent, { recursive: true });
    const uri = await withTimeout(api.clone(vscode.Uri.parse(url), { parentPath: vscode.Uri.file(parent), postCloneAction: 'none' }), 5 * 60 * 1000);
    if (uri && fs.existsSync(path.join(uri.fsPath, '.git'))) { gitLog.appendLine(`  API: ok (${uri.fsPath})`); return { ok: true, dir: uri.fsPath }; }
    gitLog.appendLine('  API: clone cancelado ou sem resultado.');
  } catch (e) { gitLog.appendLine(`  API falhou: ${e.message}`); }
  return r;
}

/** Clona o repositório da squad na pasta da extensão e conecta. */
async function cloneRepo() {
  const ws = engine.state && engine.state.workspace;
  const url = ws && cloneUrlOf(ws.repo);
  if (!url) { openPanel('settings'); vscode.window.showWarningMessage('Cadastre o repositório de artefatos da squad em Configurações e equipe.'); return; }
  if (cloning) return;
  cloning = true;
  try {
    const existing = managedRoot(ws.repo);
    const r = existing ? { ok: true, dir: existing } : await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `AI-DLC: clonando ${ws.repo}…` },
      () => cloneManaged(url, cloneParent(ws.repo)));
    if (!r.ok) {
      const c = await vscode.window.showErrorMessage(`Não foi possível clonar ${ws.repo}: ${r.error} A extensão usa as credenciais Git desta máquina; ela nunca pede senha ou token.`, 'Tentar de novo', 'Ver detalhes', 'Configurações');
      if (c === 'Tentar de novo') setTimeout(cloneRepo, 0);
      if (c === 'Ver detalhes') gitLog.show(true);
      if (c === 'Configurações') openPanel('settings');
      return;
    }
    await checkoutBranch(r.dir, ws.branch);
    boundRepo = ws.repo;
    engine.setRepo(new Repo(r.dir, { managed: true }));
    await engine.autoConnect();
    updateStatus();
    logCheck();
    if (!engine.connected) { await vscode.commands.executeCommand('aidlcFig.sidebar.focus'); setTimeout(() => post({ type: 'repoFlow' }), 400); }
    else vscode.window.setStatusBarMessage(`AI-DLC: ${ws.repo} clonado e conectado.`, 6000);
  } finally { cloning = false; }
}

/** Executa a fase no modelo do Copilot: agente + skills em sequência (pipeline real). Mostra o motivo se falhar. */
async function runPipeline(state, demandId, phaseId, hooks) {
  const x = findPhaseIn(state, demandId, phaseId);
  const label = x ? `${x.d.key} · ${x.def ? x.def.name : phaseId}` : phaseId;
  const t = () => new Date().toLocaleTimeString('pt-BR');
  const llm = {
    pickModel: copilot.pickModel,
    stream: copilot.stream,
  };
  const names = [];
  const logHooks = {
    isCanceled: hooks.isCanceled,
    onStep: (i, status, progress) => {
      hooks.onStep(i, status, progress);
      if (status === 'running' && progress === 1) runLog.appendLine(`[${t()}] ${label} · passo ${i + 1}: ${names[i] || ''} → modelo…`);
      if (status === 'done') runLog.appendLine(`[${t()}] ${label} · passo ${i + 1} concluído.`);
    },
  };
  try {
    const plan = pipeline.buildSteps(state, lc.phaseOf(state, demandId, phaseId));
    plan.steps.forEach((st) => names.push(`${st.kind === 'agent' ? 'agente' : 'skill'} ${st.name}`));
    runLog.appendLine(`[${t()}] ${label}: pipeline com ${plan.steps.length} passo(s): ${names.join(' → ')}`);
    const r = await pipeline.runPhase(llm, state, demandId, phaseId, logHooks);
    runLog.appendLine(`[${t()}] ${label}: artefato gerado por ${r.model} (${r.content.length} caracteres).`);
    return r;
  } catch (e) {
    runLog.appendLine(`[${t()}] ${label}: falhou: ${e.message}`);
    if (e.message !== 'cancelada') {
      vscode.window.showWarningMessage(`AI-DLC: a execução de ${label} falhou: ${e.message}.`, 'Tentar de novo', 'Ver detalhes', 'Configurações').then((c) => {
        if (c === 'Tentar de novo') vscode.commands.executeCommand('aidlcFig.runPhase', demandId, phaseId);
        if (c === 'Ver detalhes') runLog.show(true);
        if (c === 'Configurações') vscode.commands.executeCommand('workbench.action.openSettings', 'aidlcFig');
      });
    }
    throw e;
  }
}

function findPhaseIn(state, demandId, phaseId) {
  try { const x = lc.phaseOf(state, demandId, phaseId); return { d: x.demand, def: x.def }; } catch (e) { return null; }
}

/** Registra no canal "AI-DLC · Git" o resultado da última validação. */
function logCheck() {
  const c = engine.lastCheck;
  gitLog.appendLine(`[${new Date().toLocaleTimeString('pt-BR')}] ${engine.connected ? 'conectado' : 'não conectado'} · clone: ${engine.repo ? engine.repo.root : 'nenhum'}`);
  if (c && !engine.connected) for (const k of c.checks || []) if (k.status !== 'ok') gitLog.appendLine(`  ${k.status === 'error' ? '✗' : '!'} ${k.label}${k.detail ? `: ${k.detail}` : ''}`);
  if (engine.info.lastError) gitLog.appendLine(`  ${engine.info.lastError}`);
}

/** Refaz o clone gerenciado; antes, guarda o que não foi publicado (abre como documentos não salvos). */
async function recloneRepo() {
  const ws = engine.state && engine.state.workspace;
  const root = ws && managedRoot(ws.repo);
  if (root) {
    const ok = await vscode.window.showWarningMessage(
      'Clonar de novo apaga o clone da extensão e baixa o repositório outra vez. Edições não publicadas abrem antes como documentos não salvos. Continuar?',
      { modal: true }, 'Clonar de novo');
    if (ok !== 'Clonar de novo') return;
    try { onSalvage(await new Repo(root, { managed: true }).salvageAndReset(), 'clone refeito a pedido'); } catch (e) { /* clone ilegível: nada a guardar */ }
    engine.setRepo(null);
    fs.rmSync(path.dirname(root), { recursive: true, force: true });
  }
  boundRepo = null;
  await cloneRepo();
}

/** RN-77 (contorno): nada é perdido sem aviso: o que não foi publicado abre como documento não salvo. */
function onSalvage(items, reason) {
  if (!items || !items.length) {
    vscode.window.showInformationMessage(`AI-DLC: o clone da extensão foi restaurado a partir do remoto (${reason}). Não havia edição pendente.`);
    return;
  }
  vscode.window.showWarningMessage(`AI-DLC: o clone da extensão foi restaurado a partir do remoto (${reason}). Abri ${items.length} item(ns) não publicado(s) como documento(s) não salvo(s) para você copiar o que quiser.`);
  for (const it of items) {
    vscode.workspace.openTextDocument({ language: it.language || 'markdown', content: `<!-- AI-DLC: ${it.name} (não publicado) -->\n${it.content}` })
      .then((doc) => vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.Beside }));
  }
}

/** Contorno p/ Copilot Agent e explorador: coloca o clone gerenciado como pasta extra do workspace. */
async function addArtifactsToWorkspace() {
  if (!engine.repo) { cloneRepo(); return; }
  const uri = vscode.Uri.file(engine.repo.root);
  const folders = vscode.workspace.workspaceFolders || [];
  if (folders.some((f) => f.uri.fsPath === uri.fsPath)) { vscode.window.showInformationMessage('Os artefatos já estão no workspace.'); return; }
  const ok = vscode.workspace.updateWorkspaceFolders(folders.length, 0, { uri, name: 'AI-DLC · artefatos' });
  if (ok) vscode.window.showInformationMessage('Artefatos adicionados ao workspace como "AI-DLC · artefatos". O Copilot Agent e a busca passam a enxergá-los; a trava e a publicação continuam valendo.');
}

async function openConfigFolder() {
  if (!engine.repo) { cloneRepo(); return; }
  await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(engine.repo.root), { forceNewWindow: true });
}

/** Ação disparada pelo host (chat, editor, comandos). Repete uma vez se o estado mudou no meio. */
async function act(action, payload) {
  let r = await engine.handle({ requestId: 'host', action, payload: payload || {}, stateRevision: engine.revision });
  if (!r.ok && r.error.code === 'STALE_STATE') r = await engine.handle({ requestId: 'host', action, payload: payload || {}, stateRevision: engine.revision });
  return r;
}
host.act = act;

async function onMessage(msg, source) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'ui') return onUiCommand(msg);
  if (!engine.state) return;
  if (msg.action === 'reset') {
    const ok = await vscode.window.showWarningMessage(
      engine.connected
        ? 'Restaurar apaga só os dados desta máquina (rascunhos e eventos) e volta ao primeiro uso. O repositório não é alterado. Continuar?'
        : 'Restaurar o exemplo apaga todas as alterações locais e volta ao primeiro uso (cadastro da squad). Continuar?',
      { modal: true }, 'Restaurar');
    if (ok !== 'Restaurar') {
      source.postMessage({ type: 'error', requestId: msg.requestId, code: 'VALIDATION', message: 'Restauração cancelada.' });
      return;
    }
    msg.stateRevision = engine.revision;
  }
  const r = await engine.handle(msg);
  if (!r.ok) source.postMessage(r.error);
  if (msg.action === 'ready' && panel && source === panel.webview && pendingNavigate) {
    panel.webview.postMessage(pendingNavigate);
    pendingNavigate = null;
  }
}

function onUiCommand(msg) {
  switch (msg.command) {
    case 'openPanel': openPanel(msg.screen, msg.params); break;
    case 'openSidebar': vscode.commands.executeCommand('aidlcFig.sidebar.focus'); if (sidebarView) sidebarView.webview.postMessage({ type: 'navigate', screen: msg.screen, params: msg.params }); break;
    case 'showTeamsLog': teams.show(true); break;
    case 'focusDemand': host.focusedDemandId = typeof msg.demandId === 'string' ? msg.demandId : null; break;
    case 'cloneRepo': cloneRepo(); break;
    case 'recloneRepo': recloneRepo(); break;
    case 'addToWorkspace': addArtifactsToWorkspace(); break;
    case 'openConfigFolder': openConfigFolder(); break;
    case 'openChat': openChat(String(msg.query || '')); break;
    case 'editArtifact': editArtifact(msg.demandId, msg.phaseId); break;
    case 'publishArtifact': publishFromFile(msg.demandId, msg.phaseId); break;
    case 'openArtifactFile': openArtifactFile(msg.demandId, msg.phaseId); break;
    default: break;
  }
}

function openPanel(screen, params) {
  if (engine.state && !engine.state.workspace.setupCompletedAt) screen = 'onboarding'; // RN-65
  if (panel) {
    panel.reveal(vscode.ViewColumn.One);
    if (screen) panel.webview.postMessage({ type: 'navigate', screen, params: params || null });
    return;
  }
  panel = vscode.window.createWebviewPanel('aidlcFig.panel', 'AI-DLC · Configuração', vscode.ViewColumn.One, {
    enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'media')], retainContextWhenHidden: true,
  });
  panel.iconPath = vscode.Uri.joinPath(extensionUri, 'media', 'icon.svg');
  panel.webview.html = html(panel.webview, extensionUri, 'panel');
  panel.webview.onDidReceiveMessage((m) => onMessage(m, panel.webview));
  panel.onDidDispose(() => { panel = null; });
  pendingNavigate = screen ? { type: 'navigate', screen, params: params || null } : null;
}

/** RN-81: avisa ao abrir quando o estado ainda não está no Git. */
async function promptConnect() {
  if (!engine.state || !engine.state.workspace.setupCompletedAt || engine.connected) return;
  const repo = engine.state.workspace.repo;
  const msg = engine.repo
    ? `AI-DLC: o repositório${repo ? ` ${repo}` : ''} ainda não está conectado. Demandas e artefatos não estão sendo versionados no Git.`
    : `AI-DLC: a extensão ainda não tem o clone de ${repo || 'o repositório da squad'}. Ela guarda o clone numa pasta própria; a pasta aberta no VS Code continua livre (ex.: o repositório do código).`;
  const c = await vscode.window.showWarningMessage(msg, engine.repo ? 'Conectar' : 'Clonar agora');
  if (c === 'Conectar') { await vscode.commands.executeCommand('aidlcFig.sidebar.focus'); setTimeout(() => post({ type: 'repoFlow' }), 400); }
  if (c === 'Clonar agora') cloneRepo();
}

async function openChat(query) {
  try {
    await vscode.commands.executeCommand('workbench.action.chat.open', { query, isPartialQuery: true });
  } catch (e) {
    vscode.window.showWarningMessage('Não encontrei o chat do Copilot neste VS Code. Use o questionário na barra lateral.');
  }
}

// ------------------------------------------------------------------ artefatos como arquivos

function findPhase(demandId, phaseId) {
  const s = engine.state;
  const d = s && s.demands.find((x) => x.id === demandId);
  const inst = d && d.phases.find((i) => i.phaseId === phaseId);
  return d && inst ? { d, inst, last: inst.artifacts[inst.artifacts.length - 1] } : null;
}

function artifactUri(d, fileName) {
  if (!engine.repo) return null;
  return vscode.Uri.file(path.join(engine.repo.root, ...engine.repo.artifactPath(d.key, fileName).split('/')));
}

/** Arquivo aberto → demanda/fase do artefato (última versão com esse nome). */
function fromUri(uri) {
  if (!engine || !engine.state || !engine.repo || uri.scheme !== 'file') return null;
  const m = ART_RE.exec(uri.fsPath);
  if (!m || !uri.fsPath.startsWith(engine.repo.root)) return null;
  const d = engine.state.demands.find((x) => x.key === m[1]);
  if (!d) return null;
  const inst = d.phases.find((i) => i.artifacts.length && i.artifacts[i.artifacts.length - 1].fileName === m[2]);
  return inst ? { d, inst, last: inst.artifacts[inst.artifacts.length - 1] } : null;
}

async function openArtifactFile(demandId, phaseId) {
  const x = findPhase(demandId, phaseId);
  if (!x || !x.last) return null;
  const uri = artifactUri(x.d, x.last.fileName);
  if (engine.connected && uri && fs.existsSync(uri.fsPath)) {
    await vscode.window.showTextDocument(uri, { preview: false, viewColumn: vscode.ViewColumn.Beside });
    return uri;
  }
  const doc = await vscode.workspace.openTextDocument({ language: 'markdown', content: x.last.content });
  await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.Beside });
  if (!engine.connected) vscode.window.showInformationMessage('Repositório não conectado: o artefato abriu como documento não salvo.');
  return null;
}
host.openArtifactFile = openArtifactFile;

async function editArtifact(demandId, phaseId) {
  if (!engine.connected) { vscode.window.showWarningMessage('Conecte o repositório Git para editar artefatos com trava.'); return; }
  const r = await act('artifact.lock', { demandId, phaseId });
  if (!r.ok) { vscode.window.showWarningMessage(r.error.message); return; }
  const uri = await openArtifactFile(demandId, phaseId);
  if (uri) {
    editBase.set(uri.toString(), r.result.lock.baseVersion);
    vscode.window.setStatusBarMessage(`AI-DLC: trava sua até ${hhmm(r.result.lock.expiresAt)}. Salve (Ctrl+S) para publicar a nova versão.`, 8000);
  }
}

/** Usado pelo /editar do chat: substitui o conteúdo no editor (sem salvar) para o usuário revisar. */
async function applyToArtifact(demandId, phaseId, content) {
  const x = findPhase(demandId, phaseId);
  const uri = x && artifactUri(x.d, x.last.fileName);
  if (!uri || !fs.existsSync(uri.fsPath)) return null;
  const doc = await vscode.workspace.openTextDocument(uri);
  const edit = new vscode.WorkspaceEdit();
  edit.replace(uri, new vscode.Range(0, 0, doc.lineCount, 0), content.endsWith('\n') ? content : `${content}\n`);
  editBase.set(uri.toString(), x.last.version);
  await vscode.workspace.applyEdit(edit);
  await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.Beside });
  return uri;
}
host.applyToArtifact = applyToArtifact;

const hhmm = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** RN-75: quem começa a editar pega a trava; se for de outra pessoa, avisa na hora. */
async function onEditorChange(e) {
  if (!e.contentChanges.length || !e.document.isDirty) return;
  const x = fromUri(e.document.uri);
  if (!x || !engine.connected) return;
  const key = e.document.uri.toString();
  const me = co.me(engine.state).id;
  const l = co.activeLock(engine.state, x.d.id, x.inst.phaseId, new Date().toISOString());
  if (l && l.memberId === me) { if (!editBase.has(key)) editBase.set(key, l.baseVersion); return; }
  if (l) {
    if (!warned.has(key)) {
      warned.add(key);
      vscode.window.showWarningMessage(`${l.memberName} está editando ${x.last.fileName} até ${hhmm(l.expiresAt)}. Você não conseguirá publicar suas alterações até lá.`);
    }
    return;
  }
  if (locking.has(key)) return;
  locking.add(key);
  if (!editBase.has(key)) editBase.set(key, x.last.version);
  const r = await act('artifact.lock', { demandId: x.d.id, phaseId: x.inst.phaseId });
  locking.delete(key);
  if (r.ok) vscode.window.setStatusBarMessage(`AI-DLC: você pegou a trava de ${x.d.key} · ${x.last.fileName} até ${hhmm(r.result.lock.expiresAt)}.`, 8000);
  else if (!warned.has(key)) { warned.add(key); vscode.window.showWarningMessage(r.error.message); }
}

async function onSaved(doc) {
  const key = doc.uri.toString();
  const reason = saveReason.get(key);
  saveReason.delete(key);
  if (reason !== undefined && reason !== vscode.TextDocumentSaveReason.Manual) return; // autosave não publica
  const x = fromUri(doc.uri);
  if (!x || !engine.connected) return;
  if (doc.getText() === x.last.content) return;
  await publish(x, doc.getText(), doc.uri);
}

async function publishFromFile(demandId, phaseId) {
  let x;
  let uri;
  if (demandId) { x = findPhase(demandId, phaseId); uri = x && artifactUri(x.d, x.last.fileName); }
  else {
    const ed = vscode.window.activeTextEditor;
    x = ed && fromUri(ed.document.uri);
    uri = ed && ed.document.uri;
  }
  if (!x || !uri) { vscode.window.showWarningMessage('Abra um artefato de .aidlc/demands/<ID>/artefatos/ para publicar.'); return; }
  const doc = await vscode.workspace.openTextDocument(uri);
  if (doc.isDirty) await doc.save();
  if (doc.getText() === x.last.content) { vscode.window.showInformationMessage('Nada mudou no artefato desde a última versão.'); return; }
  await publish(x, doc.getText(), uri);
}

/** RN-77: publica a edição como nova versão, comparando com a versão base; em conflito, mostra o diff. */
async function publish(x, content, uri) {
  const key = uri.toString();
  const me = co.me(engine.state).id;
  let l = co.activeLock(engine.state, x.d.id, x.inst.phaseId, new Date().toISOString());
  const base = editBase.has(key) ? editBase.get(key) : (l && l.memberId === me ? l.baseVersion : x.last.version);
  const rel = engine.repo.artifactPath(x.d.key, x.last.fileName);
  // O arquivo volta ao conteúdo do commit antes de sincronizar; a edição fica em memória.
  await engine.exclusive(() => engine.repo.run(['checkout', '-q', 'HEAD', '--', rel]));
  if (!l || l.memberId !== me) {
    const r = await act('artifact.lock', { demandId: x.d.id, phaseId: x.inst.phaseId });
    if (!r.ok) return showConflict(x, content, uri, r.error.message);
    l = r.result.lock;
  }
  const r = await act('artifact.saveVersion', { demandId: x.d.id, phaseId: x.inst.phaseId, content, baseVersion: base, via: 'editor' });
  if (!r.ok) return showConflict(x, content, uri, r.error.message);
  editBase.delete(key);
  warned.delete(key);
  vscode.window.showInformationMessage(`${x.d.key} · ${x.last.fileName}: v${r.result.version} publicada para revisão e enviada ao repositório. Trava liberada.`);
}

async function showConflict(x, content, uri, message) {
  const mine = await vscode.workspace.openTextDocument({ language: 'markdown', content });
  editBase.delete(uri.toString());
  await vscode.commands.executeCommand('vscode.diff', uri, mine.uri, `${x.last.fileName}: repositório ↔ sua edição`, { viewColumn: vscode.ViewColumn.Beside });
  vscode.window.showWarningMessage(`Sua edição não foi publicada: ${message} Suas alterações estão à direita do diff; leve o que quiser para o arquivo e salve de novo.`, { modal: false });
}

async function releaseLock() {
  const ed = vscode.window.activeTextEditor;
  const x = ed && fromUri(ed.document.uri);
  if (!x) { vscode.window.showWarningMessage('Abra um artefato de .aidlc/demands/<ID>/artefatos/.'); return; }
  if (ed.document.isDirty) {
    const ok = await vscode.window.showWarningMessage('Descartar as alterações não salvas e liberar a trava?', { modal: true }, 'Descartar e liberar');
    if (ok !== 'Descartar e liberar') return;
    await vscode.commands.executeCommand('workbench.action.files.revert');
  }
  await engine.exclusive(() => engine.repo.run(['checkout', '-q', 'HEAD', '--', engine.repo.artifactPath(x.d.key, x.last.fileName)]));
  const r = await act('artifact.unlock', { demandId: x.d.id, phaseId: x.inst.phaseId });
  editBase.delete(ed.document.uri.toString());
  if (r.ok) vscode.window.setStatusBarMessage('AI-DLC: trava liberada.', 5000);
  else vscode.window.showWarningMessage(r.error.message);
}

// ------------------------------------------------------------------ status e avisos

function updateStatus() {
  if (!statusItem || !engine) return;
  const i = engine.info;
  if (!engine.repo) { statusItem.text = '$(cloud-download) AI-DLC: sem clone'; statusItem.tooltip = 'Clique para clonar o repositório da squad (fica numa pasta da extensão).'; }
  else if (!engine.connected) { statusItem.text = '$(debug-disconnect) AI-DLC: local'; statusItem.tooltip = 'Repositório não conectado. Crie uma demanda ou conecte em Configurações.'; }
  else if (i.lastError) { statusItem.text = '$(warning) AI-DLC'; statusItem.tooltip = i.lastError; }
  else if (i.pendingPush) { statusItem.text = '$(cloud-upload) AI-DLC: push pendente'; statusItem.tooltip = 'Commit local feito; o envio será tentado de novo.'; }
  else { statusItem.text = `$(sync) AI-DLC ${i.lastSync ? hhmm(i.lastSync) : ''}`; statusItem.tooltip = `Sincronizado com o repositório. Atualiza a cada 60s; clique para sincronizar agora.`; }
  statusItem.show();
}

function writeNotices(events, state) {
  if (!state.workspace.teamsSimulation) return;
  for (const ev of events) {
    const at = new Date(ev.at).toLocaleString('pt-BR');
    teams.appendLine(`[${at}] → canal "${state.workspace.channel || 'sem canal'}" (simulado, nenhuma requisição enviada): ${ev.text}`);
  }
}

function onRemote(lines) {
  const msg = lines.length === 1 ? lines[0] : `${lines.length} atualizações: ${lines.slice(0, 3).join(' · ')}${lines.length > 3 ? '…' : ''}`;
  vscode.window.showInformationMessage(`AI-DLC · equipe: ${msg}`, 'Ver demandas').then((c) => { if (c) vscode.commands.executeCommand('aidlcFig.sidebar.focus'); });
}

async function handleInvalidState() {
  const choice = await vscode.window.showErrorMessage(
    'O estado salvo do AI-DLC Workbench v2 é inválido. Nada foi apagado.',
    { modal: true }, 'Restaurar exemplo', 'Exportar estado bruto');
  if (choice === 'Exportar estado bruto') await exportRaw(engine.raw);
  if (choice === 'Restaurar exemplo') await engine.replaceState(buildFixture());
}

async function exportRaw(raw) {
  const doc = await vscode.workspace.openTextDocument({ language: 'json', content: JSON.stringify(raw, null, 2) });
  await vscode.window.showTextDocument(doc, { preview: false });
}

async function activate(context) {
  extensionUri = context.extensionUri;
  teams = vscode.window.createOutputChannel(TEAMS_CHANNEL);
  gitLog = vscode.window.createOutputChannel('AI-DLC · Git');
  runLog = vscode.window.createOutputChannel('AI-DLC · Execução');
  context.subscriptions.push(gitLog, runLog);
  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  statusItem.command = 'aidlcFig.syncNow';
  context.subscriptions.push(teams, statusItem);

  storageDir = context.globalStorageUri.fsPath;
  fs.mkdirSync(storageDir, { recursive: true });
  engine = new Engine({
    load: () => context.globalState.get(STATE_KEY),
    save: (s) => context.globalState.update(STATE_KEY, s),
    repo: null, // definido por rebindRepo a partir do cadastro da squad
    managed: true,
    onSalvage,
    requireRepo: true,
    onState: broadcastState,
    onProgress: post,
    onNotices: writeNotices,
    onRemote,
    pipeline: runPipeline,
    realRuns: () => copilot.enabled(),
    onEffect: async (ef) => {
      if (ef.type !== 'doc.open') return;
      if (ef.isLatest && engine.connected) { await openArtifactFile(ef.demandId, ef.phaseId); return; }
      const doc = await vscode.workspace.openTextDocument({ language: 'markdown', content: ef.content });
      await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.Beside });
    },
  });
  host.engine = engine;
  const status = await engine.init();
  if (status === 'invalid') handleInvalidState();
  teams.appendLine(`${TEAMS_CHANNEL}: mensagens que, no produto final, iriam para o Teams em segundo plano. Nada é enviado.`);
  if (status !== 'invalid' && engine.state) {
    boundRepo = engine.state.workspace.repo;
    const root = managedRoot(boundRepo);
    if (root) engine.setRepo(new Repo(root, { managed: true }));
  }
  updateStatus();
  if (status !== 'invalid') engine.autoConnect().then(() => { updateStatus(); logCheck(); promptConnect(); });

  context.subscriptions.push(vscode.window.registerWebviewViewProvider('aidlcFig.sidebar', {
    resolveWebviewView(view) {
      sidebarView = view;
      view.webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'media')] };
      view.webview.html = html(view.webview, extensionUri, 'sidebar');
      view.webview.onDidReceiveMessage((m) => onMessage(m, view.webview));
      view.onDidDispose(() => { sidebarView = null; });
      if (engine.state && !engine.state.workspace.setupCompletedAt && !panel) openPanel('onboarding');
    },
  }));

  if (vscode.chat && vscode.chat.createChatParticipant) chat.register(context, host);

  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument((e) => onEditorChange(e).catch(() => {})),
    vscode.workspace.onWillSaveTextDocument((e) => { saveReason.set(e.document.uri.toString(), e.reason); }),
    vscode.workspace.onDidSaveTextDocument((d) => onSaved(d).catch((err) => vscode.window.showErrorMessage(err.message))),
  );

  const reg = (id, fn) => context.subscriptions.push(vscode.commands.registerCommand(id, fn));
  reg('aidlcFig.openPanel', () => openPanel('workflows'));
  reg('aidlcFig.openWorkflows', () => openPanel('workflows'));
  reg('aidlcFig.openCatalog', () => openPanel('catalog'));
  reg('aidlcFig.openMarketplace', () => openPanel('marketplace'));
  reg('aidlcFig.openSettings', () => openPanel('settings'));
  reg('aidlcFig.showTeamsLog', () => teams.show(true));
  reg('aidlcFig.exportState', () => exportRaw(engine.state || engine.raw));
  reg('aidlcFig.reset', () => onMessage({ action: 'reset', requestId: 'cmd', payload: {} }, { postMessage: () => {} }));
  reg('aidlcFig.syncNow', async () => {
    if (!engine.repo) { cloneRepo(); return; }
    if (!engine.connected) { openPanel('settings'); return; }
    const r = await engine.handle({ requestId: 'host', action: 'repo.sync', payload: {} });
    if (!r.ok) vscode.window.showWarningMessage(r.error.message);
    else if (!r.result.changed) vscode.window.setStatusBarMessage('AI-DLC: nada novo no repositório.', 4000);
  });
  reg('aidlcFig.addArtifactsToWorkspace', () => addArtifactsToWorkspace());
  reg('aidlcFig.openConfigFolder', () => openConfigFolder());
  reg('aidlcFig.recloneRepo', () => recloneRepo());
  reg('aidlcFig.connectRepo', async () => {
    if (!engine.repo) { cloneRepo(); return; }
    await vscode.commands.executeCommand('aidlcFig.sidebar.focus');
    setTimeout(() => post({ type: 'repoFlow' }), 400);
  });
  reg('aidlcFig.publishArtifact', () => publishFromFile());
  reg('aidlcFig.releaseLock', () => releaseLock());
  reg('aidlcFig.openChat', () => openChat('@aidlc '));
  reg('aidlcFig.runPhase', async (demandId, phaseId) => {
    const r = await act('phase.run', { demandId, phaseId });
    if (!r.ok) vscode.window.showWarningMessage(r.error.message);
    else { host.focusedDemandId = demandId; vscode.commands.executeCommand('aidlcFig.sidebar.focus'); if (sidebarView) sidebarView.webview.postMessage({ type: 'navigate', screen: 'lifecycle', params: { demandId } }); }
  });
  reg('aidlcFig.discoveryComplete', async (demandId, phaseId) => {
    const r = await act('discovery.complete', { demandId, phaseId });
    if (!r.ok) { vscode.window.showWarningMessage(r.error.message); return; }
    const go = await vscode.window.showInformationMessage('Conversa concluída. Gerar a história agora?', 'Gerar história');
    if (go) vscode.commands.executeCommand('aidlcFig.runPhase', demandId, phaseId);
  });

  context.subscriptions.push({ dispose: () => engine.dispose() });
}

function deactivate() { if (engine) engine.dispose(); }

module.exports = { activate, deactivate };
