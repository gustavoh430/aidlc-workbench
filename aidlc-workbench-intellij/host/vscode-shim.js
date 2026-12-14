'use strict';
// Imita a parte da API do VS Code que a extensão v2 usa e repassa ao IntelliJ (plugin Java) por linhas JSON.
// Assim o mesmo src/extension.js roda nas duas IDEs, sem cópia da lógica.
const fs = require('fs');
const path = require('path');

/** Troca termos do VS Code nos textos que o usuário lê no IntelliJ (avisos, saída e telas). */
function ideText(s) {
  if (typeof s !== 'string') return s;
  return s
    .replace(/o Git do VS Code e as credenciais/g, 'o Git e as credenciais')
    .replace(/saída do VS Code/g, 'aba Saída da janela AI-DLC')
    .replace(/(no|neste|do|o) VS Code/g, (m, p) => `${p} IntelliJ`)
    .replace(/VS Code/g, 'IntelliJ')
    .replace(/Ctrl\+S/g, process.platform === 'darwin' ? 'Cmd+S' : 'Ctrl+S');
}

class Emitter {
  constructor() { this.listeners = []; this.event = (fn) => { this.listeners.push(fn); return { dispose: () => { this.listeners = this.listeners.filter((f) => f !== fn); } }; }; }
  fire(v) { for (const f of [...this.listeners]) { try { const r = f(v); if (r && r.catch) r.catch(() => {}); } catch (e) { /* listener com erro não derruba o host */ } } }
}

class Uri {
  constructor(scheme, fsPath, raw) { this.scheme = scheme; this.fsPath = fsPath; this.path = fsPath; this.raw = raw; }
  toString() { return this.raw || `file://${this.fsPath}`; }
  static file(p) { return new Uri('file', path.resolve(p)); }
  static joinPath(u, ...parts) { return Uri.file(path.join(u.fsPath, ...parts)); }
  static parse(s) { return /^file:\/\//.test(s) ? Uri.file(decodeURIComponent(s.slice(7))) : new Uri(String(s).split(':')[0], '', String(s)); }
}

class Range { constructor(a, b, c, d) { Object.assign(this, { a, b, c, d }); } }
class WorkspaceEdit { constructor() { this.edits = []; } replace(uri, range, text) { this.edits.push({ uri, text }); } }
class CancellationTokenSource {
  constructor() { this.token = { isCancellationRequested: false, onCancellationRequested: () => ({ dispose() {} }) }; }
  cancel() { this.token.isCancellationRequested = true; }
  dispose() {}
}

const MIME = { '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };

/** Troca os recursos da webview (aidlc-res:caminho) por conteúdo embutido: o JCEF carrega o HTML como uma página só. */
function inlineHtml(html) {
  const nonce = (/nonce-([A-Za-z0-9]+)/.exec(html) || [])[1] || 'aidlc';
  const read = (p) => fs.readFileSync(p, 'utf8');
  let out = html.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">/,
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; img-src data:; font-src data:">`);
  out = out.replace(/<link rel="stylesheet" href="aidlc-res:([^"]+)">/g, (m, p) => {
    const css = read(p).replace(/url\("((?!data:)[^"]+)"\)/g, (u, rel) => {
      const f = path.join(path.dirname(p), rel);
      return fs.existsSync(f) ? `url("data:${MIME[path.extname(f)] || 'application/octet-stream'};base64,${fs.readFileSync(f).toString('base64')}")` : u;
    });
    return `<style nonce="${nonce}">${css}</style>`;
  });
  let first = true;
  out = out.replace(/<script nonce="([^"]+)" src="aidlc-res:([^"]+)"><\/script>/g, (m, n, p) => {
    const js = ideText(read(p)).replace(/<\/script/gi, '<\\/script');
    const bridge = first ? `<script nonce="${n}">/*AIDLC_BRIDGE*/</script>\n` : '';
    first = false;
    return `${bridge}<script nonce="${n}">${js}</script>`;
  });
  return out;
}

/**
 * io.send(obj): mensagem ao IntelliJ · io.request(obj): idem, com resposta · io.on(fn): mensagens do IntelliJ.
 */
function createVscode(io) {
  const docs = new Map();          // caminho → { text, dirty }
  const untitled = new Map();      // id → documento sem arquivo
  let untitledSeq = 0;
  let activePath = null;
  let folders = [];
  const commands = new Map();
  const changeDoc = new Emitter();
  const willSave = new Emitter();
  const didSave = new Emitter();
  const webviews = {};
  let sidebarProvider = null;
  let sidebarResolved = false;
  let sidebarWanted = false;     // a tela pediu a página antes de a extensão registrar a barra lateral
  let panel = null;

  function fileDoc(p) {
    const st = () => docs.get(p);
    return {
      uri: Uri.file(p),
      fileName: p,
      languageId: path.extname(p) === '.json' ? 'json' : 'markdown',
      get isDirty() { return !!(st() && st().dirty); },
      getText() { const s = st(); if (s && typeof s.text === 'string') return s.text; try { return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; } },
      get lineCount() { return this.getText().split('\n').length; },
      async save() { await io.request({ t: 'saveDoc', path: p }); return true; },
    };
  }

  function titleFor(content, language) {
    const h = /^#{1,3}\s+(.+)$/m.exec(content || '');
    const base = (h ? h[1] : (language === 'json' ? 'estado-aidlc' : 'documento-aidlc')).replace(/[\\/:*?"<>|]/g, '-').slice(0, 60).trim();
    return `${base}.${language === 'json' ? 'json' : 'md'}`;
  }

  function untitledDoc(content, language) {
    const id = `u${++untitledSeq}`;
    const doc = { uri: new Uri('untitled', '', `untitled:${id}`), fileName: titleFor(content, language), languageId: language || 'markdown',
      isDirty: false, getText: () => content, get lineCount() { return content.split('\n').length; }, async save() { return false; }, _id: id };
    untitled.set(doc.uri.toString(), doc);
    return doc;
  }

  function makeWebview(kind) {
    const received = new Emitter();
    let html = '';
    const wv = {
      options: {},
      cspSource: 'aidlc-res:',
      asWebviewUri: (u) => `aidlc-res:${u.fsPath}`,
      get html() { return html; },
      set html(v) { html = v; io.send({ t: 'html', view: kind, html: inlineHtml(v) }); },
      postMessage: (msg) => { io.send({ t: 'post', view: kind, msg }); return Promise.resolve(true); },
      onDidReceiveMessage: received.event,
      _received: received,
    };
    webviews[kind] = wv;
    return wv;
  }

  function resolveSidebar() {
    sidebarWanted = true;
    if (sidebarResolved || !sidebarProvider) return;
    sidebarResolved = true;
    const disposed = new Emitter();
    sidebarProvider.resolveWebviewView({ webview: makeWebview('sidebar'), onDidDispose: disposed.event, visible: true });
  }

  async function message(kind, level, text, rest) {
    let opts = {};
    if (rest.length && rest[0] && typeof rest[0] === 'object') opts = rest.shift();
    const buttons = rest.filter((b) => typeof b === 'string');
    if (!buttons.length && !opts.modal) { io.send({ t: 'notify', level, text: ideText(text) }); return undefined; }
    const v = await io.request({ t: 'ask', level, text: ideText(text), buttons, modal: !!opts.modal });
    return v == null ? undefined : v;
  }

  io.on((m) => {
    switch (m.t) {
      case 'web': { const wv = webviews[m.view]; if (wv) wv._received.fire(m.msg); break; }
      case 'resolveSidebar': resolveSidebar(); break;
      case 'panelClosed': if (panel) { const p = panel; panel = null; p._disposed.fire(); } break;
      case 'context': folders = Array.isArray(m.folders) ? m.folders : []; break;
      case 'activeEditor': activePath = m.path || null; break;
      case 'docChanged': {
        docs.set(m.path, { text: m.text, dirty: m.dirty !== false });
        changeDoc.fire({ document: fileDoc(m.path), contentChanges: [{ text: '' }] });
        break;
      }
      case 'docSaved': {
        docs.set(m.path, { text: m.text, dirty: false });
        const doc = fileDoc(m.path);
        willSave.fire({ document: doc, reason: m.manual ? 1 : 2 });
        didSave.fire(doc);
        break;
      }
      case 'docClosed': docs.delete(m.path); break;
      case 'cmd': vscode.commands.executeCommand(m.id, ...(m.args || [])).catch(() => {}); break;
      default: break;
    }
  });

  const vscode = {
    Uri, Range, WorkspaceEdit, CancellationTokenSource,
    ViewColumn: { Active: -1, Beside: -2, One: 1, Two: 2 },
    StatusBarAlignment: { Left: 1, Right: 2 },
    ProgressLocation: { SourceControl: 1, Window: 10, Notification: 15 },
    TextDocumentSaveReason: { Manual: 1, AfterDelay: 2, FocusOut: 3 },
    LanguageModelChatMessage: { User: (content) => ({ role: 'user', content }) },
    lm: { selectChatModels: async () => [] }, // o modelo do Copilot não está disponível para plugins do IntelliJ
    chat: undefined,
    env: { language: 'pt-br' },
    extensions: { getExtension: () => undefined },
    window: {
      showInformationMessage: (t, ...r) => message('info', 'info', t, r),
      showWarningMessage: (t, ...r) => message('warn', 'warning', t, r),
      showErrorMessage: (t, ...r) => message('error', 'error', t, r),
      setStatusBarMessage: (text) => { io.send({ t: 'statusMsg', text: ideText(text) }); return { dispose() {} }; },
      createOutputChannel: (name) => ({
        name,
        appendLine: (line) => io.send({ t: 'log', channel: name, line: ideText(String(line)) }),
        append: (line) => io.send({ t: 'log', channel: name, line: ideText(String(line)) }),
        show: () => io.send({ t: 'showLog', channel: name }),
        clear() {}, hide() {}, dispose() {},
      }),
      createStatusBarItem: () => {
        const item = { text: '', tooltip: '', command: null,
          show() { io.send({ t: 'status', text: String(item.text).replace(/\$\([\w-]+\)\s*/g, ''), icon: (/\$\(([\w-]+)\)/.exec(item.text) || [])[1] || null, tooltip: ideText(item.tooltip || ''), command: item.command }); },
          hide() {}, dispose() {} };
        return item;
      },
      withProgress: async (opts, fn) => {
        io.send({ t: 'progress', on: true, title: ideText(opts && opts.title || 'AI-DLC') });
        try { return await fn({ report() {} }, new CancellationTokenSource().token); } finally { io.send({ t: 'progress', on: false }); }
      },
      registerWebviewViewProvider: (id, provider) => { sidebarProvider = provider; if (sidebarWanted) setTimeout(resolveSidebar, 0); return { dispose() {} }; },
      createWebviewPanel: (viewType, title) => {
        const disposed = new Emitter();
        panel = { title, iconPath: null, webview: makeWebview('panel'), onDidDispose: disposed.event, _disposed: disposed,
          reveal: () => io.send({ t: 'revealPanel', title }), dispose: () => io.send({ t: 'closePanel' }) };
        io.send({ t: 'openPanel', title });
        return panel;
      },
      get activeTextEditor() { return activePath ? { document: fileDoc(activePath) } : undefined; },
      async showTextDocument(target) {
        const doc = target instanceof Uri ? fileDoc(target.fsPath) : target;
        if (doc.uri.scheme === 'file') await io.request({ t: 'openFile', path: doc.uri.fsPath });
        else io.send({ t: 'openUntitled', title: doc.fileName, language: doc.languageId, content: doc.getText() });
        return { document: doc };
      },
    },
    workspace: {
      get workspaceFolders() { return folders.map((p, index) => ({ uri: Uri.file(p), name: path.basename(p), index })); },
      updateWorkspaceFolders: (start, del, ...adds) => {
        for (const a of adds) if (a && a.uri) io.send({ t: 'attachFolder', path: a.uri.fsPath, name: a.name || path.basename(a.uri.fsPath) });
        return adds.length > 0;
      },
      getConfiguration: () => ({ get: (k, d) => d }),
      async openTextDocument(arg) {
        if (arg instanceof Uri) return fileDoc(arg.fsPath);
        if (typeof arg === 'string') return fileDoc(arg);
        return untitledDoc(String(arg && arg.content || ''), arg && arg.language);
      },
      async applyEdit(edit) {
        for (const e of edit.edits) {
          await io.request({ t: 'setDocText', path: e.uri.fsPath, text: e.text });
          docs.set(e.uri.fsPath, { text: e.text, dirty: true });
        }
        return true;
      },
      onDidChangeTextDocument: changeDoc.event,
      onWillSaveTextDocument: willSave.event,
      onDidSaveTextDocument: didSave.event,
    },
    commands: {
      registerCommand: (id, fn) => { commands.set(id, fn); return { dispose: () => commands.delete(id) }; },
      async executeCommand(id, ...args) {
        if (commands.has(id)) return commands.get(id)(...args);
        switch (id) {
          case 'aidlcFig.sidebar.focus': io.send({ t: 'focusSidebar' }); return undefined;
          case 'vscode.openFolder': io.send({ t: 'openProject', path: args[0].fsPath }); return undefined;
          case 'workbench.action.files.revert': return io.request({ t: 'revertActive' });
          case 'vscode.diff': {
            const [left, right, title] = args;
            const leftText = left.scheme === 'file' ? fileDoc(left.fsPath).getText() : '';
            const r = untitled.get(right.toString());
            io.send({ t: 'diff', title: ideText(title || 'Diff'), leftTitle: 'Repositório', rightTitle: 'Sua edição', leftText, rightText: r ? r.getText() : '', path: left.fsPath });
            return undefined;
          }
          default: throw new Error(`Comando indisponível no IntelliJ: ${id}`);
        }
      },
    },
  };
  return vscode;
}

module.exports = { createVscode, inlineHtml, ideText, Uri };
