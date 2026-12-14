/* Sidebar (360px): trabalho do dia a dia — demandas, lifecycle, artefatos, agente da fase, migração. */
(function () {
  'use strict';
  const U = window.UI;
  const { App, h, icon, act, S } = U;
  const ui = App.ui;
  ui.screen = ui.screen || 'demands';
  ui.expanded = ui.expanded || {};
  ui.filters = ui.filters || { q: '', wf: '', status: 'active' };
  ui.forms = ui.forms || {};

  function go(screen, params) {
    if (params && params.demandId && params.demandId !== ui.demandId) U.ui('focusDemand', { demandId: params.demandId });
    Object.assign(ui, { screen }, params || {});
    U.rerender();
    window.scrollTo(0, 0);
  }
  App.onNavigate = (screen, params) => go(screen, params);

  const demand = () => S().demands.find((d) => d.id === ui.demandId);
  const DONE = (s) => s === 'approved' || s === 'skipped';

  function render() {
    const root = document.getElementById('app');
    const v = App.view;
    if (v.setupRequired) { root.replaceChildren(welcome()); return; }
    if (['lifecycle', 'artifact', 'agent', 'migrate', 'discovery'].includes(ui.screen) && !demand()) ui.screen = 'demands';
    const screens = { demands, new: newDemand, lifecycle, artifact, agent, migrate, discovery };
    root.replaceChildren(top(), h('div', { class: 'sb-body' }, U.repoBanner(), (screens[ui.screen] || demands)()));
  }

  // Cabeçalho + abas conforme o Figma (tela 07): título, chip do repositório, 2 IconButtons e as abas
  // Demandas · Lifecycle · Artefatos · Agente. Workflows, Catálogo e Configurações ficam no painel.
  function currentPhaseId(d) {
    const open = d.phases.find((p) => ['running', 'review', 'ready'].includes(p.status));
    return (open || d.phases[d.phases.length - 1] || {}).phaseId;
  }
  function headerRow() {
    const iconBtn = (ic, label, screen) => h('button', { class: 'icon-btn', title: label, 'aria-label': label, onclick: () => U.ui('openPanel', { screen }) }, icon(ic, 16));
    return h('div', { class: 'sb-head' },
      h('span', { class: 'brand-title grow ellipsis', title: S().workspace.name || '' }, 'AI-DLC Workbench'),
      U.repoBadge(),
      iconBtn('workflow', 'Abrir configuração no painel', 'workflows'),
      iconBtn('settings', 'Configurações da squad', 'settings'));
  }
  function top() {
    const d = demand();
    const withArts = d ? d.phases.filter((p) => p.artifacts && p.artifacts.length) : [];
    const groups = { demands: ['demands', 'new'], lifecycle: ['lifecycle', 'migrate', 'discovery'], artifact: ['artifact'], agent: ['agent'] };
    const tab = (key, label, enabled, onclick, why) => {
      const active = groups[key].includes(ui.screen);
      return h('button', { class: `tab${active ? ' active' : ''}`, role: 'tab', 'aria-selected': active ? 'true' : 'false', disabled: !enabled, title: enabled ? null : why, onclick }, label);
    };
    const artPhase = () => {
      const pick = withArts.find((p) => p.phaseId === ui.phaseId) || withArts[withArts.length - 1];
      go('artifact', { phaseId: pick.phaseId, artifactId: pick.artifacts[pick.artifacts.length - 1].id });
    };
    return h('div', { class: 'sb-top' },
      headerRow(),
      h('div', { class: 'tabs', role: 'tablist' },
        tab('demands', 'Demandas', true, () => go('demands')),
        tab('lifecycle', 'Lifecycle', !!d, () => go('lifecycle'), 'Abra uma demanda'),
        tab('artifact', 'Artefatos', withArts.length > 0, artPhase, d ? 'Nenhum artefato gerado ainda' : 'Abra uma demanda'),
        tab('agent', 'Agente', !!d, () => go('agent', { phaseId: ui.screen === 'agent' && ui.phaseId ? ui.phaseId : currentPhaseId(d) }), 'Abra uma demanda')),
      h('div', { class: 'sb-banner' }, U.localBanner()));
  }

  // ---------- 00 Boas-vindas (squad pendente, RN-65) ----------
  function welcome() {
    const locked = (label) => h('button', { class: 'tab', disabled: true, title: 'Bloqueado até cadastrar a squad' }, icon('lock', 12), label);
    return h('div', {},
      h('div', { class: 'sb-top' },
        h('div', { class: 'sb-head' }, h('span', { class: 'brand-title grow' }, 'AI-DLC Workbench')),
        h('div', { class: 'tabs' }, locked('Demandas'), locked('Lifecycle'), locked('Artefatos'), locked('Agente'))),
      h('div', { class: 'sb-body' },
        h('div', { class: 'welcome' },
          h('h1', {}, 'Boas-vindas'),
          h('p', {}, 'Antes de usar a extensão, cadastre a sua squad. Sem isso nenhuma outra funcionalidade é liberada.'),
          h('ol', { class: 'steps' },
            [['1', 'Squad: nome, repositórios, canal e workflow padrão'], ['2', 'Equipe e papéis: membros, ao menos um TL e quem é você'], ['3', 'Revisar e concluir']]
              .map(([n, t]) => h('li', {}, h('span', { class: 'num' }, n), h('span', {}, t)))),
          h('button', { class: 'btn cta', onclick: () => U.ui('openPanel', { screen: 'onboarding' }) }, 'Cadastrar squad'),
          h('p', { class: 'muted small center' }, 'O cadastro abre no painel ao lado. Tudo fica salvo localmente.'))));
  }

  // ---------- 01 Demandas ----------
  function stageInfo(d) {
    const { version } = U.versionOf(d);
    if (!version) return { idx: 0, total: 0, stage: null };
    const idx = version.stages.findIndex((s) => s.id === d.currentStageId);
    return { idx, total: version.stages.length, stage: version.stages[idx] || null, version };
  }
  function progressOf(d) {
    const done = d.phases.filter((p) => DONE(p.status)).length;
    return { done, total: d.phases.length, pct: d.phases.length ? Math.round((done / d.phases.length) * 100) : 0 };
  }

  function demands() {
    const f = ui.filters;
    const list = S().demands.filter((d) => {
      if (f.status !== 'all' && d.status !== f.status) return false;
      if (f.wf && d.workflow.id !== f.wf) return false;
      if (f.q && !`${d.key} ${d.title}`.toLowerCase().includes(f.q.toLowerCase())) return false;
      return true;
    });
    return [
      h('div', { class: 'row' }, h('h1', { class: 'grow' }, 'Demandas'),
        h('button', { class: 'btn', onclick: () => go('new') }, icon('plus', 12), 'Nova demanda')),
      h('input', { id: 'dq', type: 'search', placeholder: 'Buscar por ID ou título', 'aria-label': 'Buscar demandas', value: f.q, oninput: (e) => { f.q = e.target.value; U.rerender(); } }),
      h('div', { class: 'row' },
        U.select('dwf', f.wf, [{ value: '', label: 'Todos os workflows' }].concat(S().workflows.map((w) => ({ value: w.id, label: w.name }))), (v) => { f.wf = v; U.rerender(); }, { 'aria-label': 'Filtrar por workflow' }),
        U.select('dst', f.status, [{ value: 'active', label: 'Em andamento' }, { value: 'done', label: 'Concluídas' }, { value: 'all', label: 'Todas' }], (v) => { f.status = v; U.rerender(); }, { 'aria-label': 'Filtrar por status' })),
      list.length ? list.map(demandCard) : h('div', { class: 'empty' }, h('span', {}, 'Nenhuma demanda com estes filtros.'), h('button', { class: 'btn secondary', onclick: () => go('new') }, 'Criar demanda')),
    ];
  }

  function demandCard(d) {
    const { wf } = U.versionOf(d);
    const si = stageInfo(d);
    const pr = progressOf(d);
    const phases = si.stage ? si.stage.phases : [];
    const roles = [...new Set(phases.map((p) => U.roleKey(p.executorRoleId)))];
    const mig = App.view.migrations[d.id];
    return h('button', { class: 'card clickable demand-card', onclick: () => go('lifecycle', { demandId: d.id }) },
      h('div', { class: 'row' }, h('span', { class: 'mono demand-key' }, d.key), h('span', { class: 'muted small' }, `${wf ? wf.name : '?'} v${d.workflow.version}`),
        h('span', { class: 'spacer' }), d.status === 'done' ? h('span', { class: 'badge ok' }, 'Concluída') : mig ? h('span', { class: 'badge info' }, `v${mig.toVersion} disponível`) : null),
      h('strong', {}, d.title),
      si.stage ? h('span', { class: 'muted small' }, `Estágio ${si.idx + 1} de ${si.total} · ${si.stage.name}${phases.length > 1 ? ' (paralelo)' : ''}`) : null,
      phases.length ? h('div', { class: 'chips' }, phases.map((p) => {
        const inst = d.phases.find((i) => i.phaseId === p.id);
        if (inst.status === 'running' && inst.run) return h('span', { class: 'row gap4 small' }, h('span', {}, p.name), U.progressView('running', inst.run.progress, `${d.id}|${p.id}|phase`));
        return h('span', { class: 'row gap4 small' }, h('span', {}, p.name), U.phaseStatus(inst.status));
      })) : null,
      h('div', { class: 'row small' }, h('progress', { max: 100, value: pr.pct, 'aria-label': `Progresso ${pr.pct}%` }), h('span', { class: 'muted' }, `${pr.pct}%`)),
      h('div', { class: 'row' },
        roles.length ? h('span', { class: 'muted small grow' }, `Com: ${roles.join(', ')}`) : h('span', { class: 'grow' }),
        phases.some((p) => { const t = U.turnOf(d.id, p, d.phases.find((i) => i.phaseId === p.id)); return t && t.mine; }) ? h('span', { class: 'badge ok' }, 'Sua vez') : null));
  }

  // ---------- 02 Nova demanda ----------
  function newDemand() {
    const f = ui.forms.newDemand || (ui.forms.newDemand = { title: '', workflowId: S().workspace.defaultWorkflowId, errors: {} });
    const options = S().workflows.filter((w) => !w.archived && U.latest(w)).map((w) => {
      const v = U.latest(w);
      return { value: w.id, label: `${w.name} · v${v.number} · ${v.stages.length} estágios · ${U.flatten(v.stages).length} fases` };
    });
    const wf = U.workflowById(f.workflowId);
    const v = U.latest(wf);
    const submit = async () => {
      try {
        const r = await U.send('demand.create', { title: f.title, workflowId: f.workflowId });
        ui.forms.newDemand = null; U.toast('Demanda criada e registrada no repositório.'); go('lifecycle', { demandId: r.demandId });
      } catch (e) {
        if (e.code === 'REPO_REQUIRED') { if (await U.repoFlow(e.extra && e.extra.check)) submit(); return; }
        U.toast(e.message || 'Erro.', true);
      }
    };
    return [
      h('button', { class: 'link back', onclick: () => go('demands') }, icon('back', 12), 'Demandas'),
      h('h1', {}, 'Nova demanda'),
      U.field('Título', U.input('nd-title', f.title, (x) => { f.title = x; }, { maxlength: 120, placeholder: 'Ex.: Pix agendado recorrente' }), { required: true, help: '3 a 120 caracteres.' }),
      U.field('Workflow', U.select('nd-wf', f.workflowId, options, (x) => { f.workflowId = x; U.rerender(); }), { required: true, help: 'A demanda fica fixada na última versão publicada.' }),
      v ? h('div', { class: 'card col gap4' },
        h('span', { class: 'label' }, `Prévia · ${wf.name} v${v.number}`),
        v.stages.map((st, i) => h('div', { class: 'row small top' },
          h('span', { class: 'muted mono' }, String(i + 1).padStart(2, '0')),
          h('span', { class: 'grow' }, st.phases.map((p) => p.name + (p.optional ? ' (opcional)' : '')).join(' · ')),
          st.phases.length > 1 ? h('span', { class: 'badge info' }, 'PARALELO') : null))) : null,
      h('button', { class: 'btn block', onclick: submit }, 'Criar demanda'),
    ];
  }

  // ---------- 03 Lifecycle ----------
  function lifecycle() {
    const d = demand();
    const { wf, version } = U.versionOf(d);
    const si = stageInfo(d);
    const pr = progressOf(d);
    const mig = App.view.migrations[d.id];
    const events = S().events.filter((e) => e.demandId === d.id).slice(0, 6);
    return [
      h('button', { class: 'link back', onclick: () => go('demands') }, icon('back', 12), 'Demandas'),
      h('div', { class: 'col gap4' },
        h('div', { class: 'row' }, h('span', { class: 'mono demand-key' }, d.key), h('span', { class: 'muted small' }, `${wf.name} v${version.number}`),
          d.status === 'done' ? h('span', { class: 'badge ok' }, 'Concluída') : null),
        h('h1', {}, d.title),
        h('div', { class: 'row small' },
          h('span', { class: 'muted' }, d.status === 'done' ? 'Todos os estágios concluídos' : `Estágio ${si.idx + 1} de ${si.total}`),
          h('span', { class: 'spacer' }), h('span', {}, `${pr.done}/${pr.total} fases · ${pr.pct}%`)),
        h('progress', { max: 100, value: pr.pct, 'aria-label': `Progresso ${pr.pct}%` })),
      mig ? h('div', { class: 'note row' },
        h('span', { class: 'grow' }, `${wf.name} v${mig.toVersion} está disponível. A demanda continua na v${version.number} até você decidir.`),
        h('button', { class: 'btn small secondary', onclick: () => go('migrate') }, 'Ver o que muda')) : null,
      version.stages.map((st, i) => stageView(d, st, i, si.idx)),
      events.length ? h('div', { class: 'col gap4' }, h('h3', {}, 'Últimos eventos'),
        events.map((e) => h('div', { class: 'ev' }, h('span', { class: 'muted' }, U.fmtDate(e.at) + (e.simulatedTeams ? ' · enviado ao Teams (simulado)' : '')), h('span', {}, e.text))),
        h('button', { class: 'link small', onclick: () => U.ui('showTeamsLog') }, 'Abrir canal de saída "AI-DLC · Teams (simulado)"')) : null,
    ];
  }

  function stageView(d, st, i, currentIdx) {
    const insts = st.phases.map((p) => d.phases.find((x) => x.phaseId === p.id));
    const done = insts.every((x) => DONE(x.status));
    const isCurrent = i === currentIdx && d.status !== 'done';
    const label = done ? h('span', { class: 'badge ok' }, 'Concluído') : isCurrent ? h('span', { class: 'badge info' }, 'Atual') : h('span', { class: 'badge outline' }, 'Bloqueado');
    let footer = null;
    if (isCurrent && st.phases.length > 1) {
      const waiting = st.phases.filter((p, k) => !DONE(insts[k].status)).map((p) => p.name);
      footer = h('div', { class: 'phase muted small' }, `O estágio fecha quando todas as fases forem aprovadas ou puladas. Aguardando: ${waiting.join(', ')}.`);
    }
    return h('section', { class: `stage${isCurrent ? ' current' : ''}`, 'aria-label': `Estágio ${i + 1}: ${st.name}` },
      h('div', { class: 'stage-h' }, h('span', { class: 'muted mono' }, `Estágio ${i + 1}`), h('strong', {}, st.name),
        st.phases.length > 1 ? h('span', { class: 'badge info' }, 'PARALELO') : null, h('span', { class: 'spacer' }), label),
      st.phases.map((p) => phaseView(d, p)), footer);
  }

  function phaseView(d, p) {
    const inst = d.phases.find((x) => x.phaseId === p.id);
    const key = `${d.id}|${p.id}`;
    const open = !!ui.expanded[key];
    const drillId = `drill-${p.id}`;
    const run = inst.run;
    const status = inst.status === 'running' && run
      ? U.progressView('running', run.progress, `${key}|phase`)
      : U.phaseStatus(inst.status);
    const { version } = U.versionOf(d);
    const missing = (p.inputs || []).filter((x) => x.required).filter((x) => {
      const ii = d.phases.find((y) => y.phaseId === x.phaseId);
      return !ii || ii.status !== 'approved';
    }).map((x) => U.phaseName(d, x.phaseId));
    const last = inst.artifacts[inst.artifacts.length - 1];
    const actions = [];
    const active = d.status !== 'done';
    const isConv = !!(p.conversation && p.conversation.enabled);
    const conv = inst.conversation || { status: 'open', messages: [] };
    const convPending = isConv && conv.status !== 'complete';
    const lock = U.lockOf(d.id, p.id);
    const mine = lock && lock.memberId === (U.me() || {}).id;
    const connected = App.view.repo && App.view.repo.connected;
    const pe = U.can(d.id, p.id, 'execute'); // RN-86: executar, editar, conversar
    const pa = U.can(d.id, p.id, 'approve'); // RN-87: aprovar, rejeitar, devolver
    const ps = U.can(d.id, p.id, 'skip'); // RN-88: pular (executor ou aprovador)
    const stageIdx = version.stages.findIndex((st) => st.phases.some((x) => x.id === p.id));
    const curIdx = d.status === 'done' ? Infinity : version.stages.findIndex((st) => st.id === d.currentStageId);
    if (active && inst.status === 'ready') {
      const why = missing.length ? `Aguardando: ${missing.join(', ')}` : convPending ? 'Conclua a conversa com o PO antes de gerar' : null;
      if (isConv && convPending) {
        actions.push(U.gate(h('button', { class: 'btn small', onclick: () => U.ui('openChat', { query: `@aidlc /discovery ${d.key} ` }) }, icon('chat', 12), 'Conversar no chat @aidlc'), pe));
        actions.push(h('button', { class: 'btn small secondary', onclick: () => go('discovery', { phaseId: p.id }) }, pe.ok ? 'Questionário' : 'Ver conversa'));
      }
      actions.push(h('button', { class: `btn small${isConv && convPending ? ' ghost' : ''}`, disabled: !!why || !pe.ok, title: why || (pe.ok ? null : pe.reason), onclick: () => runPhase(d, p) }, icon('play', 12), isConv ? 'Gerar história' : 'Executar'));
      if (p.optional) actions.push(U.gate(h('button', { class: 'btn small ghost', onclick: () => skipPhase(d, p) }, 'Pular'), ps));
    }
    if (active && inst.status === 'running') actions.push(U.gate(h('button', { class: 'btn small danger', onclick: () => act('phase.cancel', { demandId: d.id, phaseId: p.id }, 'Execução cancelada.') }, icon('stop', 12), 'Cancelar execução'), pe));
    if (inst.status === 'review') actions.push(h('button', { class: `btn small${pa.ok ? '' : ' secondary'}`, onclick: () => go('artifact', { phaseId: p.id, artifactId: last.id }) }, pa.ok ? 'Revisar artefato' : 'Ver artefato'));
    if (connected && last && (inst.status === 'review' || (inst.status === 'ready' && last)) && active && !lock) actions.push(U.gate(h('button', { class: 'btn small ghost', onclick: () => U.ui('editArtifact', { demandId: d.id, phaseId: p.id }) }, icon('edit', 12), 'Editar'), pe));
    if (DONE(inst.status) && stageIdx <= curIdx) actions.push(U.gate(h('button', { class: 'btn small ghost', onclick: () => reopenPhase(d, p, stageIdx) }, icon('undo', 12), 'Devolver'), pa));
    if ((inst.status === 'approved' || inst.status === 'ready') && last) actions.push(h('button', { class: 'btn small ghost', onclick: () => go('artifact', { phaseId: p.id, artifactId: last.id }) }, inst.status === 'approved' ? 'Ver artefato' : 'Histórico'));
    if (inst.status !== 'locked') actions.push(h('button', { class: 'btn small ghost', onclick: () => go('agent', { phaseId: p.id }) }, 'Agente da fase'));
    return h('div', { class: 'phase' },
      h('div', { class: 'phase-main' },
        h('button', { class: 'icon-btn', 'aria-expanded': String(open), 'aria-controls': drillId, 'aria-label': `${open ? 'Recolher' : 'Expandir'} agente e skills de ${p.name}`, onclick: () => { ui.expanded[key] = !open; U.rerender(); } },
          h('span', { class: `chev${open ? ' open' : ''}` }, icon('chevron', 12))),
        h('div', { class: 'grow col gap4' },
          h('div', { class: 'row' }, h('strong', {}, p.name), p.optional ? h('span', { class: 'badge outline' }, 'opcional') : null),
          h('span', { class: 'muted small' }, `${U.roleKey(p.executorRoleId)} executa · ${U.roleKey(p.approverRoleId)} aprova`)),
        status),
      active ? U.turnLine(d.id, p, inst) : null,
      inst.status === 'ready' && missing.length ? h('div', { class: 'muted small phase-actions' }, `Aguardando entrada obrigatória: ${missing.join(', ')}`) : null,
      inst.status === 'skipped' ? h('div', { class: 'muted small phase-actions' }, `Pulada: ${inst.skippedReason || ''}`) : null,
      isConv && inst.status === 'ready' ? h('div', { class: 'muted small phase-actions' }, conv.status === 'complete'
        ? `Conversa com o PO concluída (${conv.messages.filter((m) => m.role === 'po').length} respostas).`
        : `Conversa com o PO: ${conv.messages.filter((m) => m.role === 'po').length} resposta(s). Responda pelo chat @aidlc ou pelo questionário.`) : null,
      lock ? h('div', { class: `note small${mine ? '' : ' warn'} lockline` },
        h('span', { class: 'grow' }, icon('edit', 12), mine ? ` Você está editando ${last ? last.fileName : ''} até ${U.hhmm(lock.expiresAt)}.` : ` ${lock.memberName} está editando até ${U.hhmm(lock.expiresAt)}. Aprovar e rejeitar ficam bloqueados.`),
        mine ? h('span', { class: 'row gap4' },
          h('button', { class: 'btn small', onclick: () => U.ui('publishArtifact', { demandId: d.id, phaseId: p.id }) }, 'Publicar edição'),
          h('button', { class: 'btn small ghost', onclick: () => U.ui('openArtifactFile', { demandId: d.id, phaseId: p.id }) }, 'Abrir'),
          h('button', { class: 'btn small ghost', onclick: () => act('artifact.unlock', { demandId: d.id, phaseId: p.id }, 'Trava liberada.') }, 'Liberar')) : null) : null,
      actions.length ? h('div', { class: 'phase-actions' }, actions) : null,
      open ? drill(d, p, inst, drillId, version) : null);
  }

  /** RN-55: drill-down com agente e skills, cada um com anel e %. */
  function drill(d, p, inst, id) {
    const key = `${d.id}|${p.id}`;
    let steps;
    if (inst.run) steps = inst.run.steps;
    else {
      steps = [{ kind: 'agent', refId: p.agent.id, name: U.itemName(p.agent.id), version: p.agent.version, status: 'queued', progress: 0 }]
        .concat(p.skills.map((x) => ({ kind: 'skill', refId: x.id, name: U.itemName(x.id), version: x.version, status: 'queued', progress: 0 })));
    }
    const done = inst.run && inst.run.finishedAt;
    const dur = done ? Math.max(1, Math.round((new Date(inst.run.finishedAt) - new Date(inst.run.startedAt)) / 1000)) : null;
    return h('div', { class: 'drill', id, role: 'group', 'aria-label': `Agente e skills de ${p.name}` },
      steps.map((s, i) => h('div', { class: `step ${s.kind}` },
        icon(s.kind === 'agent' ? 'bot' : 'sparkles', s.kind === 'agent' ? 14 : 12),
        h('div', { class: 'grow col', style: null },
          h('span', { class: 'ellipsis' }, s.kind === 'agent' ? h('strong', {}, s.name) : s.name),
          h('span', { class: 'muted small mono' }, `${s.kind === 'agent' ? 'agente' : `skill ${i}`} · v${s.version}`)),
        U.progressView(s.status, s.progress, `${key}|${i}`))),
      steps.length === 1 ? h('span', { class: 'muted small' }, 'Esta fase não usa skills.') : null,
      !inst.run ? h('span', { class: 'muted small' }, inst.status === 'locked' ? 'Libera quando o estágio anterior for concluído.' : 'Ainda não executado nesta versão.') : null,
      dur ? h('span', { class: 'muted small' }, `Concluído em ${dur}s (simulado). Ordem das skills = prioridade sugerida.`) : null);
  }

  async function runPhase(d, p) {
    ui.expanded[`${d.id}|${p.id}`] = true; // abre o drill-down para acompanhar
    await act('phase.run', { demandId: d.id, phaseId: p.id });
  }

  async function skipPhase(d, p) {
    const v = await U.dialog({
      title: `Pular ${p.name}`,
      body: (vals) => U.field('Justificativa', h('textarea', { id: 'skip-reason', maxlength: 500, oninput: (e) => { vals.reason = e.target.value; } }), { required: true, help: 'Fica registrada no histórico (3 a 500 caracteres).' }),
      okLabel: 'Pular fase',
      validate: (vals) => ((vals.reason || '').trim().length < 3 ? 'Escreva uma justificativa com ao menos 3 caracteres.' : null),
    });
    if (v) await act('phase.skip', { demandId: d.id, phaseId: p.id, reason: v.reason }, 'Fase pulada.');
  }

  /** RN-70: devolver a fase; o estágio dela volta a ser o atual e os posteriores voltam a bloqueados. */
  async function reopenPhase(d, p, stageIdx) {
    const { version } = U.versionOf(d);
    const later = version.stages.slice(stageIdx + 1).flatMap((st) => st.phases)
      .filter((x) => { const i = d.phases.find((y) => y.phaseId === x.id); return i && i.status !== 'locked'; });
    const v = await U.dialog({
      title: `Devolver ${p.name}`,
      body: (vals) => h('div', { class: 'col' },
        h('p', {}, `${d.key} volta ao estágio "${version.stages[stageIdx].name}". ${p.name} fica pronta para refazer${p.conversation && p.conversation.enabled ? ' e a conversa com o PO é reaberta para complemento' : ''}.`),
        later.length ? h('div', { class: 'note warn' }, `Voltam a bloqueadas (artefatos ficam no histórico como substituídos): ${later.map((x) => x.name).join(', ')}.`) : null,
        U.field('Motivo da devolução', h('textarea', { id: 'reopen-reason', maxlength: 500, oninput: (e) => { vals.reason = e.target.value; } }), { required: true, help: 'Ex.: "PO pediu para incluir limite por horário". Vai para o histórico e para o Teams.' })),
      okLabel: 'Devolver fase', okClass: 'danger',
      validate: (vals) => ((vals.reason || '').trim().length < 3 ? 'Escreva o motivo com ao menos 3 caracteres.' : null),
    });
    if (v) await act('phase.reopen', { demandId: d.id, phaseId: p.id, reason: v.reason }, 'Fase devolvida. Colaboradores avisados.');
  }

  // ---------- 03c Questionário de discovery (alternativa ao chat) ----------
  function discovery() {
    const d = demand();
    const p = U.flatten(U.versionOf(d).version.stages).find((f) => f.def.id === ui.phaseId);
    const inst = p && d.phases.find((x) => x.phaseId === p.def.id);
    const back = h('button', { class: 'link back', onclick: () => go('lifecycle') }, icon('back', 12), d.key);
    if (!p || !p.def.conversation || !p.def.conversation.enabled) return [back, h('div', { class: 'empty' }, 'Esta fase não é conversacional.')];
    const conv = inst.conversation || { status: 'open', messages: [] };
    const fk = `disc-${d.id}-${p.def.id}`;
    const f = ui.forms[fk] || (ui.forms[fk] = { answers: {} });
    const answeredQs = new Set(conv.messages.filter((m) => m.role === 'agent').map((m) => m.text));
    const qs = p.def.conversation.questions.filter((q) => !answeredQs.has(q));
    const nPo = conv.messages.filter((m) => m.role === 'po').length;
    const pe = U.can(d.id, p.def.id, 'execute');
    const open = inst.status === 'ready' && conv.status !== 'complete' && pe.ok;
    const save = async () => {
      const answers = qs.map((q) => ({ question: q, answer: f.answers[q] || '' })).filter((a) => a.answer.trim());
      if (!answers.length) { U.toast('Responda ao menos uma pergunta.', true); return; }
      const r = await act('discovery.answers', { demandId: d.id, phaseId: p.def.id, answers }, 'Respostas registradas no repositório.');
      if (r) { ui.forms[fk] = { answers: {} }; U.rerender(); }
    };
    return [
      back,
      h('h1', {}, `Conversa com o PO · ${p.def.name}`),
      h('p', { class: 'muted small' }, 'O agente usa estas respostas para escrever a história. Prefere conversar? O chat @aidlc faz as perguntas uma a uma e aprofunda as respostas vagas.'),
      pe.ok ? null : h('div', { class: 'note neutral small' }, `${pe.reason} Você pode acompanhar a conversa, mas não responder.`),
      U.gate(h('button', { class: 'btn secondary', onclick: () => U.ui('openChat', { query: `@aidlc /discovery ${d.key} ` }) }, icon('chat', 12), 'Conversar no chat @aidlc'), pe),
      conv.messages.length ? h('div', { class: 'col gap4' }, h('h3', {}, `Conversa até agora · ${nPo} resposta(s)`),
        h('div', { class: 'convo', 'data-scroll': 'convo' }, conv.messages.map((m) => h('div', { class: `msg ${m.role}` },
          h('span', { class: 'muted small' }, `${m.role === 'po' ? m.by : 'Agente'} · ${U.fmtDate(m.at)}`), h('span', {}, m.text))))) : null,
      open && qs.length ? h('div', { class: 'col' }, h('h3', {}, 'Perguntas do roteiro'),
        qs.map((q) => U.field(q, h('textarea', { id: `${fk}-q${p.def.conversation.questions.indexOf(q)}`, maxlength: 4000, rows: 3, value: f.answers[q] || '', oninput: (e) => { f.answers[q] = e.target.value; } }))),
        h('button', { class: 'btn', onclick: save }, 'Salvar respostas')) : null,
      open ? h('div', { class: 'card col gap4' },
        h('span', { class: 'small' }, `Para concluir são necessárias ao menos ${Math.min(3, p.def.conversation.questions.length)} respostas do PO.`),
        h('button', { class: 'btn secondary', disabled: nPo < Math.min(3, p.def.conversation.questions.length), onclick: async () => {
          const r = await act('discovery.complete', { demandId: d.id, phaseId: p.def.id }, 'Conversa concluída. Já é possível gerar a história.');
          if (r) go('lifecycle');
        } }, icon('check', 12), 'Concluir conversa')) : null,
      conv.status === 'complete' && inst.status === 'ready' ? h('div', { class: 'note ok col gap4' }, 'Conversa concluída.',
        h('div', { class: 'row gap4' },
          U.gate(h('button', { class: 'btn small', onclick: async () => { await runPhase(d, p.def); go('lifecycle'); } }, icon('play', 12), 'Gerar história'), pe),
          U.gate(h('button', { class: 'btn small ghost', onclick: () => act('discovery.reopen', { demandId: d.id, phaseId: p.def.id }, 'Conversa reaberta.') }, 'Reabrir para complementar'), pe))) : null,
    ];
  }

  // ---------- 04 Revisão do artefato ----------
  function artifact() {
    const d = demand();
    const inst = d.phases.find((x) => x.phaseId === ui.phaseId);
    const p = U.flatten(U.versionOf(d).version.stages).find((f) => f.def.id === ui.phaseId);
    if (!inst || !p) { ui.screen = 'lifecycle'; return lifecycle(); }
    const art = inst.artifacts.find((a) => a.id === ui.artifactId) || inst.artifacts[inst.artifacts.length - 1];
    const back = h('button', { class: 'link back', onclick: () => go('lifecycle') }, icon('back', 12), d.key);
    if (!art) return [back, h('div', { class: 'empty' }, 'Esta fase ainda não tem artefato.')];
    const canDecide = inst.status === 'review' && art.state === 'draft' && d.status !== 'done';
    const pa = U.can(d.id, p.def.id, 'approve');
    const pe = U.can(d.id, p.def.id, 'execute');
    const lock = U.lockOf(d.id, p.def.id);
    const lockedByOther = lock && lock.memberId !== (U.me() || {}).id;
    const connected = App.view.repo && App.view.repo.connected;
    const isLatest = inst.artifacts[inst.artifacts.length - 1].id === art.id;
    const origin = art.provenance.edited ? `Editado por ${art.provenance.editedBy}${art.provenance.via === 'copilot' ? ' com o Copilot' : ' no editor'}`
      : art.provenance.model === 'copilot' ? `Gerado pelo Copilot${art.provenance.modelName ? ` (${art.provenance.modelName})` : ''}${art.provenance.pipeline ? ` · ${art.provenance.pipeline.length} passo(s): ${art.provenance.pipeline.map((p) => p.name).join(' → ')}` : ''}` : 'Simulado (template, sem modelo)';
    const f = ui.forms.reject || (ui.forms.reject = { note: '' });
    const stateBadge = { draft: h('span', { class: 'badge warn' }, 'Rascunho'), approved: h('span', { class: 'badge ok' }, 'Aprovado'), rejected: h('span', { class: 'badge danger' }, 'Rejeitado'),
      superseded: h('span', { class: 'badge outline' }, 'Substituído'), returned: h('span', { class: 'badge warn' }, 'Devolvido') };
    return [
      back,
      h('div', { class: 'row' }, h('h1', { class: 'grow' }, p.def.name), stateBadge[art.state]),
      h('div', { class: 'row small' }, h('span', { class: 'mono' }, art.fileName), h('span', { class: 'muted' }, `v${art.version} · ${U.fmtDate(art.createdAt)}`)),
      h('div', { class: 'card prov' },
        h('span', { class: 'muted' }, 'Agente'), h('span', {}, art.provenance.agent),
        h('span', { class: 'muted' }, 'Skills'), h('span', {}, art.provenance.skills.join(' → ') || '—'),
        h('span', { class: 'muted' }, 'Workflow'), h('span', {}, `v${art.provenance.workflowVersion} · ${art.provenance.phaseKey}`),
        h('span', { class: 'muted' }, 'Origem'), h('span', {}, origin),
        art.provenance.validation ? h('span', { class: 'muted' }, 'Tipo') : null,
        art.provenance.validation ? h('span', {}, `${art.provenance.validation.typeName} · `, art.provenance.validation.ok
          ? h('span', { class: 'badge ok' }, `${art.provenance.validation.checked} seções obrigatórias ok`)
          : h('span', { class: 'badge warn', title: 'O pipeline tentou corrigir uma vez. Revise antes de aprovar.' }, `Faltam: ${art.provenance.validation.missing.join(', ')}`)) : null),
      h('pre', { class: 'artifact', tabindex: '0', 'aria-label': 'Conteúdo do artefato' }, art.content),
      h('div', { class: 'row gap4' },
        h('button', { class: 'btn ghost', onclick: () => act('artifact.open', { demandId: d.id, artifactId: art.id }) }, icon('ext', 12), connected && isLatest ? 'Abrir arquivo' : 'Abrir no editor (não salvo)'),
        connected && isLatest && !lock && d.status !== 'done' && ['review', 'ready'].includes(inst.status) ? U.gate(h('button', { class: 'btn ghost', onclick: () => U.ui('editArtifact', { demandId: d.id, phaseId: p.def.id }) }, icon('edit', 12), 'Editar com trava'), pe) : null),
      lock ? h('div', { class: `note small${lockedByOther ? ' warn' : ''}` }, lockedByOther ? `${lock.memberName} está editando até ${U.hhmm(lock.expiresAt)}. Aprovar e rejeitar ficam bloqueados até a nova versão ser publicada ou a trava expirar.` : `Você está editando até ${U.hhmm(lock.expiresAt)}. Salve o arquivo (Ctrl+S) para publicar a nova versão.`) : null,
      canDecide && !pa.ok ? h('div', { class: 'note neutral small' }, `${pa.reason} A decisão fica com ${U.turnOf(d.id, p.def, inst).people.join(', ') || 'o aprovador'}.`) : null,
      canDecide && !lockedByOther && pa.ok ? h('div', { class: 'card col' },
        h('h3', {}, `Decisão · aprovador ${U.roleKey(p.def.approverRoleId)}`),
        h('button', { class: 'btn', onclick: async () => { const r = await act('phase.approve', { demandId: d.id, phaseId: p.def.id }, 'Fase aprovada. Colaboradores avisados pelo Teams (simulado).'); if (r) go('lifecycle'); } }, icon('check', 12), 'Aprovar'),
        U.field('Nota da rejeição', h('textarea', { id: 'rej-note', maxlength: 500, value: f.note, oninput: (e) => { f.note = e.target.value; } }), { help: 'Obrigatória para rejeitar. Só esta fase volta a pronta.' }),
        h('button', { class: 'btn danger', onclick: async () => {
          if (f.note.trim().length < 3) { U.toast('Escreva uma nota com ao menos 3 caracteres.', true); return; }
          const r = await act('phase.reject', { demandId: d.id, phaseId: p.def.id, note: f.note }, 'Fase rejeitada.');
          if (r) { ui.forms.reject = null; go('lifecycle'); }
        } }, 'Rejeitar com nota'),
        h('p', { class: 'muted small' }, 'Aprovações e rejeições avisam os colaboradores pelo Teams, em segundo plano.')) : null,
      inst.artifacts.length > 1 || art.decision ? h('div', { class: 'col gap4' }, h('h3', {}, 'Histórico de versões'),
        inst.artifacts.slice().reverse().map((a) => h('button', { class: `card tight clickable${a.id === art.id ? ' selected' : ''}`, onclick: () => go('artifact', { artifactId: a.id }) },
          h('div', { class: 'row small' }, h('span', { class: 'mono' }, `v${a.version}`), stateBadge[a.state], h('span', { class: 'spacer' }), h('span', { class: 'muted' }, U.fmtDate(a.createdAt))),
          a.decision ? h('span', { class: 'muted small' }, `${a.decision.by}${a.decision.note ? `: "${a.decision.note}"` : ''}`) : null))) : null,
    ];
  }

  // ---------- 05 Agente da fase ----------
  function agent() {
    const d = demand();
    const { version } = U.versionOf(d);
    const f = U.flatten(version.stages).find((x) => x.def.id === ui.phaseId);
    if (!f) { ui.screen = 'lifecycle'; return lifecycle(); }
    const p = f.def;
    const inst = d.phases.find((x) => x.phaseId === p.id);
    const ag = U.agentById(p.agent.id);
    return [
      h('button', { class: 'link back', onclick: () => go('lifecycle') }, icon('back', 12), d.key),
      h('h1', {}, `Agente · ${p.name}`),
      h('div', { class: 'note warn' }, 'Simulação: na PoC nenhum prompt é executado. "Gerar artefato" cria um documento de exemplo a partir do template da fase.'),
      h('div', { class: 'card col gap4' },
        h('div', { class: 'row' }, h('strong', { class: 'grow' }, ag ? ag.name : '(removido do catálogo)'), h('span', { class: 'badge outline mono' }, `v${p.agent.version}`), ag ? h('span', { class: 'badge' }, U.ORIGIN[ag.origin]) : null),
        ag ? h('span', { class: 'muted small' }, ag.description) : null,
        h('span', { class: 'muted small' }, `Versão travada na v${version.number} do workflow (RN-50).`)),
      h('div', { class: 'col gap4' }, h('h3', {}, 'Skills (ordem = prioridade sugerida)'),
        p.skills.length ? p.skills.map((x, i) => h('div', { class: 'row small' }, h('span', { class: 'muted mono' }, `${i + 1}.`), h('span', { class: 'grow' }, U.itemName(x.id)), h('span', { class: 'mono muted' }, `v${x.version}`))) : h('span', { class: 'muted small' }, 'Nenhuma skill.')),
      h('div', { class: 'col gap4' }, h('h3', {}, 'Entradas'),
        p.inputs.length ? p.inputs.map((x) => {
          const ii = d.phases.find((y) => y.phaseId === x.phaseId);
          return h('div', { class: 'row small' }, h('span', { class: 'grow' }, U.phaseName(d, x.phaseId)), h('span', { class: 'muted' }, x.required ? 'obrigatória' : 'opcional'), U.phaseStatus(ii ? ii.status : 'locked'));
        }) : h('span', { class: 'muted small' }, 'Nenhuma entrada.')),
      p.guidance ? h('div', { class: 'col gap4' }, h('h3', {}, 'Orientação'), h('p', { class: 'small' }, p.guidance)) : null,
      inst.status === 'ready' && d.status !== 'done' ? U.gate(h('button', { class: 'btn block', onclick: async () => { await runPhase(d, p); go('lifecycle'); } }, icon('play', 12), 'Gerar artefato de teste'), U.can(d.id, p.id, 'execute')) : null,
    ];
  }

  // ---------- 13 Migrar demanda ----------
  function migrate() {
    const d = demand();
    const mig = App.view.migrations[d.id];
    const { wf } = U.versionOf(d);
    const back = h('button', { class: 'link back', onclick: () => go('lifecycle') }, icon('back', 12), d.key);
    if (!mig) return [back, h('div', { class: 'empty' }, 'Não há versão mais nova para esta demanda.')];
    const phaseChanges = mig.changes.filter((c) => c.kind === 'phase');
    const kindLabel = { added: ['Nova', 'ok'], changed: ['Alterada', 'warn'], moved: ['Movida', 'info'], removed: ['Removida', 'danger'] };
    const statusLabel = { approved: 'aprovada', skipped: 'pulada', review: 'em revisão', ready: 'pronta', locked: 'futura' };
    return [
      back,
      h('h1', {}, `Migrar para v${mig.toVersion}?`),
      h('p', { class: 'small' }, `${d.key} está em ${wf.name} v${mig.fromVersion}. Migrar é opcional: você pode continuar na v${mig.fromVersion} até o fim.`),
      h('div', { class: 'col gap4' }, h('h3', {}, 'O que muda para esta demanda'),
        phaseChanges.length ? phaseChanges.map((c) => h('div', { class: 'row top small' }, h('span', { class: `badge ${kindLabel[c.change][1]}` }, kindLabel[c.change][0]),
          h('span', { class: 'grow' }, h('strong', {}, c.name), c.details.length ? ` · ${c.details.join('; ')}` : ''))) : h('span', { class: 'muted small' }, 'Só mudanças de estrutura.')),
      h('div', { class: 'note ok' }, 'Nada que você já fez se perde: fases aprovadas, puladas ou em revisão mantêm status e artefatos.'),
      h('div', { class: 'col gap4' }, h('h3', {}, `Como fica (v${mig.toVersion})`),
        mig.stages.map((st, i) => h('div', { class: 'card tight col gap4' },
          h('span', { class: 'small' }, h('span', { class: 'muted mono' }, `${i + 1} `), h('strong', {}, st.name), mig.currentStageName === st.name ? h('span', { class: 'badge info' }, ' atual') : null),
          mig.result.filter((r) => r.stageId === st.id).map((r) => h('div', { class: 'row small' }, h('span', { class: 'grow' }, r.name), r.isNew ? h('span', { class: 'badge ok' }, 'nova') : null, h('span', { class: 'muted' }, statusLabel[r.status] || r.status)))))),
      mig.blocked.length
        ? h('div', { class: 'note danger col gap4' }, h('strong', {}, 'Migração bloqueada (RN-52)'), mig.blocked.map((b) => h('span', {}, b)))
        : h('p', { class: 'muted small' }, 'Bloqueia se uma fase já feita não existir na nova versão ou ficar à frente de fases não feitas.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost grow', onclick: () => go('lifecycle') }, `Manter na v${mig.fromVersion}`),
        h('button', { class: 'btn grow', disabled: mig.blocked.length > 0, onclick: async () => {
          if (!(await U.confirm(`Migrar ${d.key}`, `A demanda passa a seguir a v${mig.toVersion}. Esta ação não pode ser desfeita.`, 'Migrar'))) return;
          const r = await act('demand.migrate', { demandId: d.id, toVersion: mig.toVersion }, `Demanda migrada para v${mig.toVersion}.`);
          if (r) go('lifecycle');
        } }, `Migrar para v${mig.toVersion}`)),
    ];
  }

  U.init(render);
})();
