'use strict';
// Repositório Git de artefatos: validação, estrutura padrão .aidlc/, leitura/gravação do estado
// compartilhado e operações git (commit, push, pull). Usa o git instalado e as credenciais que o
// usuário já configurou; a extensão nunca pede nem guarda senha ou token.
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { flatten } = require('../core/workflow');

const DIR = '.aidlc';
const SAFE_SEG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;

function git(cwd, args, opts) {
  const o = opts || {};
  return new Promise((resolve) => {
    execFile('git', args, {
      cwd, timeout: o.timeout || 20000, maxBuffer: 16 * 1024 * 1024,
      env: Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' }),
    }, (err, stdout, stderr) => {
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout: String(stdout || ''), stderr: String(stderr || ''), timedOut: !!(err && err.killed) });
    });
  });
}

/** owner/repo a partir da URL do remoto (https, ssh ou caminho local). */
function slugOf(url) {
  const m = /([^/:\\]+)[/\\]([^/\\]+?)(?:\.git)?[/\\]?$/.exec(String(url || '').trim());
  return m ? `${m[1]}/${m[2]}` : '';
}
function cloneUrlOf(repo) {
  const r = String(repo || '').trim();
  if (!r) return '';
  if (/^(https?:\/\/|git@|ssh:\/\/|file:\/\/|\/)/.test(r)) return r;
  return `https://github.com/${r.replace(/\.git$/, '')}.git`;
}

const json = (o) => `${JSON.stringify(o, null, 2)}\n`;

const README = `# AI-DLC · estrutura do repositório

Gerenciada pela extensão AI-DLC Workbench. Cada alteração vira um commit.

- \`squad.json\`: squad, papéis e membros
- \`catalog.json\`: agentes e skills
- \`workflows/<chave>/v<N>.json\`: versões publicadas (imutáveis)
- \`demands/<ID>/demand.json\`: demanda e versão de workflow fixada
- \`demands/<ID>/phases/<fase>.json\`: estado de cada fase, histórico de artefatos e decisões
- \`demands/<ID>/artefatos/*.md\`: última versão de cada artefato (edite com trava pela extensão ou pelo chat @aidlc)
- \`demands/<ID>/conversas/<fase>.md\`: conversa de discovery com o PO
- \`locks/<ID>/<fase>.json\`: travas de edição (expiram em 2 h)
`;

function squadShared(ws) {
  const { currentMemberId, setupStep, setupCompletedAt, ...shared } = ws; // eslint-disable-line no-unused-vars
  return shared;
}

function instForRepo(inst) {
  const c = JSON.parse(JSON.stringify(inst));
  if (c.status === 'running') { c.status = 'ready'; delete c.run; } // execução em andamento é local
  return c;
}

function transcriptMd(demand, def, conv) {
  const lines = [`# Conversa de ${def.name} · ${demand.key}`, '', `Status: ${conv.status === 'complete' ? 'concluída' : 'em andamento'}`, ''];
  for (const m of conv.messages) lines.push(m.role === 'po' ? `**PO (${m.by}):** ${m.text}` : `**Agente:** ${m.text}`, '');
  return lines.join('\n');
}

/** Estado → arquivos (caminho relativo → conteúdo). */
function serialize(state) {
  const files = new Map();
  const put = (segs, content) => { if (segs.every((x) => SAFE_SEG.test(x))) files.set([DIR, ...segs].join('/'), content); };
  put(['README.md'], README);
  put(['squad.json'], json(squadShared(state.workspace)));
  put(['catalog.json'], json(state.catalog));
  for (const wf of state.workflows) {
    if (!wf.versions.length) continue; // workflow nunca publicado é só rascunho local
    put(['workflows', wf.key, 'workflow.json'], json({ id: wf.id, key: wf.key, name: wf.name, description: wf.description, archived: wf.archived }));
    for (const v of wf.versions) put(['workflows', wf.key, `v${v.number}.json`], json(v));
  }
  for (const d of state.demands) {
    const wf = state.workflows.find((w) => w.id === d.workflow.id);
    const v = wf && wf.versions.find((x) => x.number === d.workflow.version);
    if (!v) continue;
    put(['demands', d.key, 'demand.json'], json({ id: d.id, key: d.key, title: d.title, createdAt: d.createdAt, workflow: d.workflow }));
    for (const f of flatten(v.stages)) {
      const inst = d.phases.find((i) => i.phaseId === f.def.id);
      if (!inst) continue;
      put(['demands', d.key, 'phases', `${f.def.key}.json`], json(instForRepo(inst)));
      const last = inst.artifacts[inst.artifacts.length - 1];
      if (last) put(['demands', d.key, 'artefatos', last.fileName], last.content);
      if (inst.conversation && inst.conversation.messages.length) put(['demands', d.key, 'conversas', `${f.def.key}.md`], transcriptMd(d, f.def, inst.conversation));
    }
  }
  for (const l of state.locks || []) put(['locks', l.demandKey, `${l.phaseKey}.json`], json(l));
  return files;
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; }
}
function listDirs(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch (e) { return []; }
}
function listFiles(dir, ext) {
  try { return fs.readdirSync(dir).filter((f) => f.endsWith(ext)); } catch (e) { return []; }
}

class Repo {
  constructor(root) {
    this.root = root;
    this.hasRemote = false;
    this.branch = null;
  }

  abs(rel) { return path.join(this.root, ...rel.split('/')); }
  hasStructure() { return fs.existsSync(this.abs(`${DIR}/squad.json`)); }
  run(args, opts) { return git(this.root, args, opts); }

  /** RN-81: valida pasta, git, remoto, branch e estrutura. */
  async check(expectedRepo, expectedBranch) {
    const checks = [];
    const add = (key, label, status, detail) => checks.push({ key, label, status, detail: detail || '' });
    const res = { checks, hasStructure: false, isRepo: false, hasRemote: false, remoteUrl: '', branch: '' };
    if (!this.root || !fs.existsSync(this.root)) {
      add('folder', 'Pasta do repositório aberta no VS Code', 'error', 'Abra a pasta do clone do repositório da squad (Arquivo → Abrir Pasta).');
      res.ok = false; return res;
    }
    add('folder', 'Pasta aberta no VS Code', 'ok', path.basename(this.root));
    const ver = await git(this.root, ['--version'], { timeout: 5000 });
    if (ver.code !== 0) { add('git', 'Git instalado', 'error', 'Instale o Git e reabra o VS Code.'); res.ok = false; return res; }
    const inside = await this.run(['rev-parse', '--show-toplevel'], { timeout: 5000 });
    if (inside.code !== 0) {
      add('repo', 'A pasta é um repositório Git', 'error', 'Clone o repositório da squad nesta pasta ou use "Inicializar Git aqui" para testar localmente.');
      res.ok = false; return res;
    }
    res.isRepo = true;
    const top = path.resolve(inside.stdout.trim());
    if (top !== path.resolve(fs.realpathSync(this.root)) && top !== path.resolve(this.root)) add('repo', 'Repositório Git', 'warn', `A pasta está dentro de outro repositório (${top}). A estrutura será criada em ${this.root}.`);
    else add('repo', 'A pasta é um repositório Git', 'ok');
    const email = await this.run(['config', 'user.email'], { timeout: 5000 });
    if (!email.stdout.trim()) add('identity', 'Identidade do Git (user.name / user.email)', 'error', 'Configure com git config user.name e user.email para poder fazer commits.');
    else add('identity', 'Identidade do Git', 'ok', email.stdout.trim());
    const br = await this.run(['rev-parse', '--abbrev-ref', 'HEAD'], { timeout: 5000 });
    res.branch = br.code === 0 ? br.stdout.trim() : (await this.run(['symbolic-ref', '--short', 'HEAD'])).stdout.trim();
    this.branch = res.branch;
    if (expectedBranch && res.branch && res.branch !== expectedBranch) add('branch', 'Branch configurada na squad', 'warn', `A branch atual é ${res.branch}; a squad usa ${expectedBranch}. A extensão usa a branch atual.`);
    const remote = await this.run(['remote', 'get-url', 'origin'], { timeout: 5000 });
    if (remote.code !== 0) {
      add('remote', 'Remoto origin', 'warn', 'Sem remoto: tudo fica só nesta máquina e não há sincronização com a equipe.');
    } else {
      res.remoteUrl = remote.stdout.trim();
      const exp = String(expectedRepo || '').toLowerCase();
      res.remoteSlug = slugOf(res.remoteUrl);
      if (exp && !res.remoteUrl.toLowerCase().replace(/\.git$/, '').replace(/\/+$/, '').endsWith(exp.replace(/\.git$/, ''))) {
        res.mismatch = true;
        add('match', `Pasta aberta é o repositório da squad (${expectedRepo})`, 'error', `A pasta aberta aponta para ${res.remoteUrl}. Clone ${expectedRepo} ou use a pasta aberta e atualize o cadastro da squad.`);
      } else if (exp) add('match', `Pasta aberta é o repositório da squad (${expectedRepo})`, 'ok');
      const ls = await this.run(['ls-remote', '--heads', 'origin'], { timeout: 20000 });
      if (ls.code !== 0) {
        add('remote', 'Repositório remoto existe e está acessível', 'error', ls.timedOut ? 'Tempo esgotado ao acessar o remoto.' : (ls.stderr.trim().split('\n').pop() || 'Falha ao acessar o remoto (verifique acesso e credenciais do Git).'));
      } else {
        res.hasRemote = true;
        add('remote', 'Repositório remoto existe e está acessível', 'ok', res.remoteUrl);
        if (res.branch && !ls.stdout.includes(`refs/heads/${res.branch}`)) add('remoteBranch', `Branch ${res.branch} no remoto`, 'warn', 'Ainda não existe no remoto; será criada no primeiro push.');
      }
    }
    this.hasRemote = res.hasRemote;
    if (res.hasRemote) await this.run(['fetch', '--quiet', 'origin'], { timeout: 20000 });
    res.hasStructure = this.hasStructure() || await this.remoteHasStructure(res.branch);
    add('structure', 'Estrutura padrão .aidlc/', res.hasStructure ? 'ok' : 'warn', res.hasStructure ? 'Encontrada: será reutilizada.' : 'Não existe: será criada (commit + push).');
    res.ok = !checks.some((c) => c.status === 'error');
    return res;
  }

  async remoteHasStructure(branch) {
    if (!this.hasRemote || !branch) return false;
    const r = await this.run(['cat-file', '-e', `origin/${branch}:${DIR}/squad.json`], { timeout: 5000 });
    return r.code === 0;
  }

  async init() {
    const r = await this.run(['init', '-b', 'main']);
    if (r.code !== 0) await this.run(['init']);
    return true;
  }

  /** Arquivos → estado compartilhado (squad, catálogo, workflows publicados, demandas, travas). */
  read() {
    const base = this.abs(DIR);
    const squad = readJson(path.join(base, 'squad.json'));
    if (!squad) return null;
    const catalog = readJson(path.join(base, 'catalog.json')) || { agents: [], skills: [] };
    const workflows = [];
    for (const key of listDirs(path.join(base, 'workflows'))) {
      const meta = readJson(path.join(base, 'workflows', key, 'workflow.json'));
      if (!meta) continue;
      const versions = listFiles(path.join(base, 'workflows', key), '.json').filter((f) => /^v\d+\.json$/.test(f))
        .map((f) => readJson(path.join(base, 'workflows', key, f))).filter(Boolean).sort((a, b) => a.number - b.number);
      workflows.push(Object.assign({}, meta, { versions, draft: null, archived: !!meta.archived }));
    }
    const demands = [];
    for (const key of listDirs(path.join(base, 'demands'))) {
      const d = readJson(path.join(base, 'demands', key, 'demand.json'));
      if (!d) continue;
      const wf = workflows.find((w) => w.id === d.workflow.id);
      const v = wf && wf.versions.find((x) => x.number === d.workflow.version);
      if (!v) continue;
      const byId = new Map(listFiles(path.join(base, 'demands', key, 'phases'), '.json')
        .map((f) => readJson(path.join(base, 'demands', key, 'phases', f))).filter(Boolean).map((p) => [p.phaseId, p]));
      d.phases = flatten(v.stages).map((f) => byId.get(f.def.id) || { phaseId: f.def.id, status: 'locked', artifacts: [] });
      d.currentStageId = null;
      d.status = 'active';
      demands.push(d);
    }
    demands.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const locks = [];
    for (const key of listDirs(path.join(base, 'locks'))) {
      for (const f of listFiles(path.join(base, 'locks', key), '.json')) { const l = readJson(path.join(base, 'locks', key, f)); if (l) locks.push(l); }
    }
    return { squad, catalog, workflows, demands, locks };
  }

  /** Grava só o que mudou entre dois retratos do estado; remove arquivos que deixaram de existir. */
  write(prevFiles, nextFiles) {
    const changed = [];
    for (const [rel, content] of nextFiles) {
      if (prevFiles && prevFiles.get(rel) === content && fs.existsSync(this.abs(rel))) continue;
      fs.mkdirSync(path.dirname(this.abs(rel)), { recursive: true });
      fs.writeFileSync(this.abs(rel), content, 'utf8');
      changed.push(rel);
    }
    if (prevFiles) {
      for (const rel of prevFiles.keys()) {
        if (nextFiles.has(rel)) continue;
        try { fs.unlinkSync(this.abs(rel)); changed.push(rel); } catch (e) { /* já removido */ }
      }
    }
    return changed;
  }

  async commit(message) {
    await this.run(['add', '-A', '--', DIR]);
    const diff = await this.run(['diff', '--cached', '--quiet', '--', DIR]);
    if (diff.code === 0) return false;
    const r = await this.run(['commit', '-q', '-m', message.slice(0, 200), '--', DIR]);
    if (r.code !== 0) throw new Error(r.stderr.trim() || 'Falha no commit.');
    return true;
  }

  async push() {
    if (!this.hasRemote) return { ok: true, skipped: true };
    const r = await this.run(['push', '-q', '-u', 'origin', 'HEAD'], { timeout: 30000 });
    return { ok: r.code === 0, rejected: /rejected|non-fast-forward|fetch first/i.test(r.stderr), error: r.stderr.trim() };
  }

  async aheadBehind() {
    const r = await this.run(['rev-list', '--left-right', '--count', 'HEAD...@{u}'], { timeout: 5000 });
    if (r.code !== 0) return { ahead: 0, behind: 0, noUpstream: true };
    const [ahead, behind] = r.stdout.trim().split(/\s+/).map((n) => parseInt(n, 10) || 0);
    return { ahead, behind };
  }

  async fetch() {
    if (!this.hasRemote) return { ok: true };
    const r = await this.run(['fetch', '--quiet', 'origin'], { timeout: 20000 });
    return { ok: r.code === 0, error: r.stderr.trim() };
  }

  /** Traz o remoto para a branch local. Em conflito, desfaz o rebase e devolve conflict=true. */
  async pull() {
    if (!this.hasRemote) return { ok: true };
    const branch = this.branch || (await this.run(['rev-parse', '--abbrev-ref', 'HEAD'])).stdout.trim();
    const exists = await this.run(['rev-parse', '--verify', '--quiet', `origin/${branch}`]);
    if (exists.code !== 0) return { ok: true, empty: true };
    const r = await this.run(['pull', '-q', '--rebase', '--autostash', 'origin', branch], { timeout: 30000 });
    if (r.code === 0) {
      await this.run(['branch', '--set-upstream-to', `origin/${branch}`], { timeout: 5000 });
      return { ok: true };
    }
    await this.run(['rebase', '--abort']);
    return { ok: false, conflict: true, error: r.stderr.trim() };
  }

  /** Desfaz o último commit da extensão e descarta as mudanças de estado (conflito de escrita). */
  async discardLastCommit(paths) {
    await this.run(['reset', '-q', '--soft', 'HEAD~1']);
    if (paths && paths.length) {
      await this.run(['reset', '-q', '--', ...paths]);
      for (const p of paths) {
        const inHead = await this.run(['cat-file', '-e', `HEAD:${p}`]);
        if (inHead.code === 0) await this.run(['checkout', '-q', 'HEAD', '--', p]);
        else { try { fs.unlinkSync(this.abs(p)); } catch (e) { /* ok */ } }
      }
    }
  }

  async headContent(rel) {
    const r = await this.run(['show', `HEAD:${rel}`], { timeout: 5000 });
    return r.code === 0 ? r.stdout : null;
  }

  artifactPath(demandKey, fileName) { return `${DIR}/demands/${demandKey}/artefatos/${fileName}`; }
}

module.exports = { Repo, serialize, git, DIR, slugOf, cloneUrlOf };
