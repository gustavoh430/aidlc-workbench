/* Utilitários compartilhados pelas webviews. Renderização só com DOM + textContent (sem innerHTML). */
(function () {
  'use strict';
  const vscode = acquireVsCodeApi();
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SVG_TAGS = new Set(['svg', 'circle', 'path', 'rect', 'g', 'line', 'polyline']);

  const App = {
    view: null,
    revision: 0,
    ui: Object.assign({}, vscode.getState() || {}),
    render: () => {},
    onNavigate: () => {},
    onState: () => {},
  };

  function saveUi() { vscode.setState(App.ui); }

  // ---------- DOM ----------
  function h(tag, props, ...children) {
    const el = SVG_TAGS.has(tag) ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
    let value;
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.setAttribute('class', v);
      else if (k === 'value') value = v;
      else if (k === 'checked') el.checked = !!v;
      else if (k === 'selected') el.selected = !!v;
      else if (k === 'disabled') el.disabled = !!v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    append(el, children);
    if (value !== undefined) el.value = value;
    return el;
  }
  function append(el, children) {
    for (const c of children) {
      if (c === null || c === undefined || c === false) continue;
      if (Array.isArray(c)) append(el, c);
      else if (c instanceof Node) el.appendChild(c);
      else el.appendChild(document.createTextNode(String(c)));
    }
  }

  const ICONS = {
    lock: 'M5 7V5a3 3 0 0 1 6 0v2M4 7h8v6H4z',
    check: 'M3 8.5l3 3 7-7',
    circle: 'M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11z',
    eye: 'M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8zM8 6a2 2 0 1 0 0 4a2 2 0 1 0 0-4z',
    skip: 'M3 4l5 4-5 4zM9 4l5 4-5 4z',
    chevron: 'M6 3.5L10.5 8 6 12.5',
    up: 'M4 10l4-4 4 4',
    down: 'M4 6l4 4 4-4',
    x: 'M4 4l8 8M12 4l-8 8',
    plus: 'M8 3v10M3 8h10',
    back: 'M10 3.5L5.5 8 10 12.5',
    play: 'M5 3.5v9l7-4.5z',
    stop: 'M4.5 4.5h7v7h-7z',
    warn: 'M8 2l6.5 11.5h-13zM8 6.5v3.5M8 11.8v.2',
    grip: 'M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01',
    ext: 'M9 3h4v4M13 3L7.5 8.5M12 9.5V13H3V4h3.5',
    store: 'M2.5 6.5l1-3.5h9l1 3.5M2.5 6.5h11v7h-11zM6 13.5V10h4v3.5',
    gear: 'M8 5.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4',
    flow: 'M2.5 3.5h4v3h-4zM9.5 9.5h4v3h-4zM4.5 6.5v4.5h5',
    box: 'M2.5 5L8 2.5 13.5 5v6L8 13.5 2.5 11zM2.5 5L8 7.5 13.5 5M8 7.5v6',
    chat: 'M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z',
    edit: 'M10.5 2.5l3 3-7.5 7.5H3v-3zM9 4l3 3',
    undo: 'M5.5 3.5L2.5 6.5l3 3M2.5 6.5h7a4 4 0 0 1 0 8H7',
    sync: 'M13 6.5A5 5 0 0 0 3.6 5M3 9.5a5 5 0 0 0 9.4 1.5M3.5 2.5V5.5h3M12.5 13.5v-3h-3',
    git: 'M5 3v10M5 8a3 3 0 0 0 3-3h1M11 5a1.5 1.5 0 1 0 0 .01M5 13a1.5 1.5 0 1 0 0 .01M5 3a1.5 1.5 0 1 0 0 .01',
  };
  function icon(name, size) {
    const s = size || 14;
    return h('svg', { width: s, height: s, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ico-svg' },
      h('path', { d: ICONS[name] || ICONS.circle }));
  }

  // ---------- Anel de progresso (RN-56) ----------
  const R = 6; const C = 2 * Math.PI * R;
  function ring(progress, done) {
    const p = Math.max(0, Math.min(100, progress || 0));
    return h('svg', { class: `ring${done ? ' done' : ''}`, width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': 'true' },
      h('circle', { class: 'track', cx: 8, cy: 8, r: R, fill: 'none', 'stroke-width': 2.5 }),
      h('circle', { class: 'arc', cx: 8, cy: 8, r: R, fill: 'none', 'stroke-width': 2.5, 'stroke-linecap': 'round', transform: 'rotate(-90 8 8)', 'stroke-dasharray': `${(C * p) / 100} ${C}` }));
  }
  function stepLabel(status, progress) {
    if (status === 'done') return 'Concluído 100%';
    if (status === 'running') return `Executando ${progress}%`;
    return 'Aguardando 0%';
  }
  /** Indicador com anel + texto; `key` permite atualizar no lugar a cada mensagem de progresso. */
  function progressView(status, progress, key) {
    const done = status === 'done';
    return h('span', { class: `status ${done ? 'st-done' : status === 'running' ? 'st-running' : 'st-locked'}`, dataset: key ? { prog: key } : undefined },
      ring(done ? 100 : progress, done), h('span', { class: 'lbl' }, stepLabel(status, progress)));
  }
  function updateProgressEl(el, status, progress) {
    const done = status === 'done';
    const arc = el.querySelector('.arc');
    const svg = el.querySelector('.ring');
    if (arc) arc.setAttribute('stroke-dasharray', `${(C * (done ? 100 : progress)) / 100} ${C}`);
    if (svg) svg.setAttribute('class', `ring${done ? ' done' : ''}`);
    el.setAttribute('class', `status ${done ? 'st-done' : status === 'running' ? 'st-running' : 'st-locked'}`);
    const lbl = el.querySelector('.lbl');
    if (lbl) lbl.textContent = stepLabel(status, progress);
  }
  const announced = {};
  function applyProgress(msg) {
    // atualiza a cópia local do estado
    const st = App.view && App.view.state;
    const d = st && st.demands.find((x) => x.id === msg.demandId);
    const inst = d && d.phases.find((p) => p.phaseId === msg.phaseId);
    if (inst && inst.status === 'running') inst.run = msg.run;
    const base = `${msg.demandId}|${msg.phaseId}`;
    document.querySelectorAll('[data-prog]').forEach((el) => {
      const k = el.dataset.prog;
      if (k === `${base}|phase`) updateProgressEl(el, msg.run.progress >= 100 ? 'done' : 'running', msg.run.progress);
      else if (k.startsWith(`${base}|`)) {
        const i = parseInt(k.slice(base.length + 1), 10);
        const s = msg.run.steps[i];
        if (s) updateProgressEl(el, s.status, s.progress);
      }
    });
    const q = Math.floor(msg.run.progress / 25);
    if (announced[base] !== q) { // leitores de tela: a cada 25%
      announced[base] = q;
      const name = phaseName(d, msg.phaseId);
      sr(`${name}: ${msg.run.progress >= 100 ? 'concluída' : `executando ${msg.run.progress}%`}`);
    }
  }

  // ---------- Status de fase ----------
  const PHASE_STATUS = {
    locked: { label: 'Bloqueada', icon: 'lock' },
    ready: { label: 'Pronta', icon: 'circle' },
    running: { label: 'Executando', icon: 'play' },
    review: { label: 'Em revisão', icon: 'eye' },
    approved: { label: 'Aprovada', icon: 'check' },
    skipped: { label: 'Pulada', icon: 'skip' },
  };
  function phaseStatus(status) {
    const s = PHASE_STATUS[status] || PHASE_STATUS.locked;
    return h('span', { class: `status st-${status}` }, h('span', { class: 'ico' }, icon(s.icon)), s.label);
  }

  // ---------- Mensagens com o host ----------
  let seq = 0;
  const pending = new Map();
  function send(action, payload) {
    const requestId = `r${Date.now().toString(36)}${(seq++).toString(36)}`;
    return new Promise((resolve, reject) => {
      pending.set(requestId, { resolve, reject });
      vscode.postMessage({ requestId, action, payload: payload || {}, stateRevision: App.revision });
    });
  }
  /** Envia e mostra o erro como toast; devolve o resultado ou null. */
  async function act(action, payload, okMsg, retried) {
    try {
      const r = await send(action, payload);
      if (okMsg) toast(okMsg);
      return r || {};
    } catch (e) {
      // RN-81: ação bloqueada até conectar o repositório; conecta e repete a ação uma vez.
      if (e.code === 'REPO_REQUIRED' && !retried && !String(action).startsWith('repo.')) {
        if (await repoFlow(e.extra && e.extra.check)) return act(action, payload, okMsg, true);
        return null;
      }
      toast(e.message || 'Erro.', true);
      return null;
    }
  }
  function ui(command, extra) { vscode.postMessage(Object.assign({ type: 'ui', command }, extra || {})); }

  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (!m || typeof m !== 'object') return;
    if (m.type === 'state') {
      App.view = m.view;
      App.revision = m.revision;
      App.onState(m);
      rerender();
      const p = m.requestId && pending.get(m.requestId);
      if (p) { pending.delete(m.requestId); p.resolve(m.result || {}); }
    } else if (m.type === 'error') {
      const p = pending.get(m.requestId);
      if (p) { pending.delete(m.requestId); const e = new Error(m.message); Object.assign(e, m); p.reject(e); }
      else if (m.message) toast(m.message, true);
    } else if (m.type === 'progress') {
      applyProgress(m);
    } else if (m.type === 'repoFlow') {
      repoFlow(null);
    } else if (m.type === 'navigate') {
      App.onNavigate(m.screen, m.params);
    }
  });

  // ---------- Render com preservação de foco e rolagem ----------
  function rerender() {
    if (!App.view) return;
    const active = document.activeElement;
    const id = active && active.id;
    let sel = null;
    try { sel = id && active.selectionStart !== undefined ? [active.selectionStart, active.selectionEnd] : null; } catch (e) { sel = null; }
    const scrolls = {};
    document.querySelectorAll('[data-scroll]').forEach((el) => { scrolls[el.dataset.scroll] = el.scrollTop; });
    const y = window.scrollY;
    App.render();
    document.querySelectorAll('[data-scroll]').forEach((el) => { if (scrolls[el.dataset.scroll]) el.scrollTop = scrolls[el.dataset.scroll]; });
    window.scrollTo(0, y);
    if (id) {
      const el = document.getElementById(id);
      if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* tipo sem seleção */ } } }
    }
    saveUi();
  }

  // ---------- Toast, leitor de tela e diálogos ----------
  function toast(text, error) {
    const box = document.getElementById('toast');
    const t = h('div', { class: `toast${error ? ' error' : ''}` }, text);
    box.appendChild(t);
    setTimeout(() => t.remove(), error ? 6000 : 3000);
  }
  function sr(text) { const el = document.getElementById('sr'); if (el) { el.textContent = ''; setTimeout(() => { el.textContent = text; }, 30); } }

  /** Diálogo modal (elemento <dialog>, com foco preso). `body` pode ser função que recebe o objeto de valores. */
  function dialog({ title, body, okLabel, okClass, cancelLabel, validate }) {
    return new Promise((resolve) => {
      const values = {};
      const errBox = h('div', { class: 'err danger-text small', role: 'alert' });
      const content = typeof body === 'function' ? body(values) : body;
      const okBtn = h('button', { class: `btn ${okClass || ''}`, type: 'submit' }, okLabel || 'Confirmar');
      const dlg = h('dialog', { 'aria-label': title },
        h('form', { method: 'dialog', class: 'dlg', onsubmit: (e) => {
          e.preventDefault();
          const err = validate ? validate(values) : null;
          if (err) { errBox.textContent = err; return; }
          dlg.close(); dlg.remove(); resolve(values);
        } },
        h('h2', {}, title), content, errBox,
        h('div', { class: 'actions' },
          h('button', { class: 'btn ghost', type: 'button', onclick: () => { dlg.close(); dlg.remove(); resolve(null); } }, cancelLabel || 'Cancelar'),
          okBtn)));
      dlg.addEventListener('cancel', () => { dlg.remove(); resolve(null); });
      document.body.appendChild(dlg);
      dlg.showModal();
    });
  }
  function confirm(title, text, okLabel, danger) {
    return dialog({ title, body: h('p', {}, text), okLabel, okClass: danger ? 'danger' : '' }).then((v) => !!v);
  }

  // ---------- Campos ----------
  let fid = 0;
  function field(label, control, opts) {
    const o = opts || {};
    const id = control.id || `f${fid++}`;
    control.id = id;
    if (o.error) { control.classList.add('invalid'); control.setAttribute('aria-invalid', 'true'); control.setAttribute('aria-describedby', `${id}-err`); }
    return h('div', { class: `field ${o.class || ''}` },
      h('label', { for: id }, label, o.required ? ' *' : ''),
      control,
      o.help ? h('span', { class: 'help' }, o.help) : null,
      o.error ? h('span', { class: 'err', id: `${id}-err` }, o.error) : null);
  }
  function input(id, value, oninput, attrs) {
    return h('input', Object.assign({ id, type: 'text', value: value || '', oninput: (e) => oninput(e.target.value) }, attrs || {}));
  }
  function select(id, value, options, onchange, attrs) {
    return h('select', Object.assign({ id, value: value || '', onchange: (e) => onchange(e.target.value) }, attrs || {}),
      options.map((o) => h('option', { value: o.value, disabled: o.disabled }, o.label)));
  }

  // ---------- Consultas ao estado ----------
  const S = () => App.view.state;
  const role = (id) => S().workspace.roles.find((r) => r.id === id);
  const roleKey = (id) => (role(id) || { key: '—' }).key;
  const agentById = (id) => S().catalog.agents.find((a) => a.id === id);
  const skillById = (id) => S().catalog.skills.find((x) => x.id === id);
  const itemName = (id) => (agentById(id) || skillById(id) || { name: '(removido)' }).name;
  const workflowById = (id) => S().workflows.find((w) => w.id === id);
  const latest = (wf) => (wf && wf.versions.length ? wf.versions[wf.versions.length - 1] : null);
  function versionOf(demand) {
    const wf = workflowById(demand.workflow.id);
    return { wf, version: wf && wf.versions.find((v) => v.number === demand.workflow.version) };
  }
  function flatten(stages) {
    const out = [];
    stages.forEach((stage, stageIndex) => stage.phases.forEach((def) => out.push({ def, stage, stageIndex })));
    return out;
  }
  function phaseName(demand, phaseId) {
    if (!demand) return 'Fase';
    const { version } = versionOf(demand);
    const f = version && flatten(version.stages).find((x) => x.def.id === phaseId);
    return f ? f.def.name : 'Fase';
  }
  const me = () => S().workspace.members.find((m) => m.id === S().workspace.currentMemberId);
  const fmtDate = (iso) => { try { return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return iso; } };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `id${Date.now()}${Math.random().toString(16).slice(2)}`);
  const ORIGIN = { builtin: 'Builtin', local: 'Local', marketplace: 'Marketplace', harness: 'Harness' };

  function init(render) {
    App.render = render;
    vscode.postMessage({ requestId: 'init', action: 'ready', payload: {}, stateRevision: 0 });
  }

  // ---------- Repositório Git e travas ----------
  const hhmm = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  function lockOf(demandId, phaseId) {
    const now = Date.now();
    return (S().locks || []).find((l) => l.demandId === demandId && l.phaseId === phaseId && Date.parse(l.expiresAt) > now) || null;
  }
  function repoBadge() {
    const r = (App.view && App.view.repo) || {};
    if (!r.connected) return h('span', { class: 'badge outline', title: r.root ? 'Repositório ainda não conectado: crie uma demanda ou conecte em Configurações.' : 'Nenhuma pasta aberta no VS Code.' }, 'Local');
    const sync = h('button', { class: 'icon-btn', title: 'Sincronizar agora', 'aria-label': 'Sincronizar com o repositório agora', onclick: () => act('repo.sync', {}) }, icon('sync', 12));
    if (r.lastError) return h('span', { class: 'row gap4' }, h('span', { class: 'badge warn', title: r.lastError }, icon('warn', 12), 'Git'), sync);
    if (r.pendingPush) return h('span', { class: 'row gap4' }, h('span', { class: 'badge warn', title: 'Commit local feito; o envio ao remoto será tentado de novo.' }, 'push pendente'), sync);
    return h('span', { class: 'row gap4' }, h('span', { class: 'badge ok', title: `${r.hasRemote ? r.remoteUrl : 'Sem remoto (só local)'} · ${r.branch || ''}. Atualiza a cada ${r.syncSeconds || 60}s.` },
      icon('git', 12), r.lastSync ? hhmm(r.lastSync) : 'Git'), sync);
  }
  function checkList(check) {
    const ico = { ok: 'check', warn: 'warn', error: 'x' };
    return h('ul', { class: 'checks' }, (check.checks || []).map((c) => h('li', { class: `chk ${c.status}` },
      h('span', { class: 'ico' }, icon(ico[c.status] || 'circle', 12)),
      h('span', { class: 'col' }, h('span', {}, c.label), c.detail ? h('span', { class: 'muted small' }, c.detail) : null))));
  }
  /** RN-81: mostra a validação do repositório e conduz até conectar. Devolve true se conectou. */
  let flowOpen = false;
  async function repoFlow(check) {
    if (flowOpen) return false;
    flowOpen = true;
    try { return await repoFlowInner(check); } finally { flowOpen = false; }
  }
  async function repoFlowInner(check) {
    let chk = check;
    const cloneBtn = (c) => h('button', { class: 'btn secondary', type: 'button', onclick: () => ui('cloneRepo', { url: c.cloneUrl || '' }) },
      c.expectedRepo ? `Clonar ${c.expectedRepo}…` : 'Clonar repositório…');
    const intro = h('p', { class: 'small' }, 'Demandas, artefatos, conversas e workflows publicados ficam versionados no repositório Git da squad, na pasta aberta no VS Code. Nada é salvo só nesta máquina.');
    for (let i = 0; i < 5; i++) {
      if (!chk) { try { chk = (await send('repo.check', {})).check; } catch (e) { if (e.extra && e.extra.check) chk = e.extra.check; else { toast(e.message, true); return false; } } }
      if (chk.noFolder) {
        const v = await dialog({
          title: 'Conectar ao repositório da squad',
          body: h('div', { class: 'col' }, intro, checkList(chk),
            h('p', { class: 'small' }, 'Clonar usa o Git do VS Code e as suas credenciais (ex.: login do GitHub); depois o VS Code oferece abrir a pasta clonada.'),
            cloneBtn(chk)),
          okLabel: 'Abrir pasta…',
        });
        if (v) ui('openFolder');
        return false;
      }
      if (!chk.isRepo) {
        const v = await dialog({ title: 'Conectar ao repositório da squad', body: h('div', { class: 'col' }, intro, checkList(chk),
          h('p', { class: 'small' }, 'A pasta aberta não é um repositório Git. Clone o repositório da squad, ou inicialize o Git aqui para testar sem remoto.'),
          cloneBtn(chk)), okLabel: 'Inicializar Git aqui' });
        if (!v) return false;
        try { chk = (await send('repo.init', {})).check; } catch (e) { toast(e.message, true); return false; }
        continue;
      }
      const onlyMismatch = chk.mismatch && (chk.checks || []).filter((c) => c.status === 'error').every((c) => c.key === 'match');
      if (!chk.ok && onlyMismatch) {
        const v = await dialog({
          title: 'A pasta aberta não é o repositório da squad',
          body: (vals) => h('div', { class: 'col' }, intro, checkList(chk),
            h('div', { class: 'row gap4' }, cloneBtn(chk),
              h('button', { class: 'btn ghost', type: 'submit', onclick: () => { vals.adopt = true; } }, `Usar ${chk.remoteSlug || 'a pasta aberta'} e atualizar a squad`))),
          okLabel: 'Validar de novo',
        });
        if (!v) return false;
        if (v.adopt) {
          try {
            const r = await send('repo.connect', { adopt: true, includeLocal: true });
            toast(r.created ? 'Estrutura criada e enviada ao repositório.' : 'Repositório conectado; estrutura reutilizada.');
            return true;
          } catch (e) { if (e.extra && e.extra.check) { chk = e.extra.check; continue; } toast(e.message, true); return false; }
        }
        chk = null;
        continue;
      }
      if (!chk.ok) {
        const v = await dialog({ title: 'O repositório não passou na validação', body: h('div', { class: 'col' }, checkList(chk), chk.mismatch ? cloneBtn(chk) : null), okLabel: 'Validar de novo' });
        if (!v) return false;
        chk = null;
        continue;
      }
      const local = chk.localDemands || [];
      const v = await dialog({
        title: chk.hasStructure ? 'Estrutura encontrada' : 'Criar estrutura padrão',
        body: (vals) => {
          vals.includeLocal = true;
          return h('div', { class: 'col' }, checkList(chk),
            h('p', { class: 'small' }, chk.hasStructure
              ? `A pasta .aidlc/ já existe: squad, workflows e demandas do repositório serão reutilizados.${local.length ? ` As demandas só desta máquina (${local.join(', ')}) são substituídas pelas do repositório.` : ''}`
              : 'Será criada a pasta .aidlc/ (squad, catálogo, workflows publicados, demandas, artefatos, conversas e travas) com um commit e push.'),
            !chk.hasStructure && local.length ? h('label', { class: 'row gap4 small' },
              h('input', { type: 'checkbox', id: 'repo-local', checked: true, onchange: (e) => { vals.includeLocal = e.target.checked; } }),
              `Levar as demandas desta máquina, com artefatos e histórico (${local.join(', ')})`) : null);
        },
        okLabel: chk.hasStructure ? 'Reutilizar e conectar' : 'Criar estrutura e conectar',
      });
      if (!v) return false;
      try {
        const r = await send('repo.connect', { includeLocal: v.includeLocal !== false });
        toast(r.created ? 'Estrutura criada e enviada ao repositório.' : 'Repositório conectado; estrutura reutilizada.');
        return true;
      } catch (e) {
        if (e.code === 'REPO_REQUIRED' && e.extra) { chk = e.extra.check; continue; }
        toast(e.message, true); return false;
      }
    }
    return false;
  }

  /** Aviso fixo enquanto o repositório não está conectado. */
  function repoBanner() {
    const r = (App.view && App.view.repo) || {};
    if (r.connected || (App.view && App.view.setupRequired)) return null;
    return h('div', { class: 'note warn col gap4' },
      h('span', {}, 'Repositório Git não conectado: demandas e artefatos ainda não estão sendo versionados.'),
      h('button', { class: 'btn small', onclick: () => repoFlow(null) }, icon('git', 12), 'Conectar ao repositório'));
  }

  window.UI = {
    App, h, icon, ring, progressView, phaseStatus, PHASE_STATUS, send, act, ui, toast, sr, dialog, confirm, field, input, select,
    rerender, saveUi, init, role, roleKey, agentById, skillById, itemName, workflowById, latest, versionOf, flatten, phaseName,
    me, fmtDate, uuid, ORIGIN, S, hhmm, lockOf, repoBadge, repoFlow, checkList, repoBanner,
  };
})();
