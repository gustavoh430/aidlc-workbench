'use strict';
const artifacts = require('./artifacts');
const { ActionError, uid, len, throwIf, addEvent } = require('./util');
const { flatten, getWorkflow, latest } = require('./workflow');
const { findAny } = require('./catalog');

const DONE = (st) => st === 'approved' || st === 'skipped';

function findDemand(state, id) {
  const d = state.demands.find((x) => x.id === id);
  if (!d) throw new ActionError('NOT_FOUND', 'Demanda não encontrada.');
  return d;
}

function context(state, demand) {
  const wf = getWorkflow(state, demand.workflow.id);
  const version = wf.versions.find((v) => v.number === demand.workflow.version);
  if (!version) throw new ActionError('NOT_FOUND', 'Versão de workflow da demanda não encontrada.');
  return { wf, version, flat: flatten(version.stages) };
}

function phaseOf(state, demandId, phaseId) {
  const demand = findDemand(state, demandId);
  const ctxw = context(state, demand);
  const inst = demand.phases.find((p) => p.phaseId === phaseId);
  const f = ctxw.flat.find((x) => x.def.id === phaseId);
  if (!inst || !f) throw new ActionError('NOT_FOUND', 'Fase não encontrada nesta demanda.');
  return { demand, inst, def: f.def, stage: f.stage, stageIndex: f.stageIndex, ...ctxw };
}

function requireActive(demand) {
  if (demand.status === 'done') throw new ActionError('INVALID_TRANSITION', 'A demanda está concluída; nenhuma ação de execução é permitida (RN-47).');
}

function roleLabel(state, roleId) {
  const r = state.workspace.roles.find((x) => x.id === roleId);
  if (!r) return 'papel removido';
  const people = state.workspace.members.filter((m) => m.roleId === roleId).map((m) => m.name);
  return people.length ? `${r.key} (${people.join(', ')})` : r.key;
}

function currentMemberName(state) {
  const m = state.workspace.members.find((x) => x.id === state.workspace.currentMemberId);
  return m ? m.name : 'Usuário local';
}

function nextKey(state) {
  const counts = {};
  let max = 0;
  for (const d of state.demands) {
    const m = /^([A-Z][A-Z0-9]*)-(\d+)$/.exec(d.key);
    if (!m) continue;
    counts[m[1]] = (counts[m[1]] || 0) + 1;
  }
  const fromSquad = () => {
    const w = String(state.workspace.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^squad\s+/i, '').split(/\s+/)[0] || '';
    const k = w.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    return /^[A-Z]/.test(k) ? k : 'DEM';
  };
  const prefix = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || fromSquad();
  for (const d of state.demands) {
    const m = new RegExp(`^${prefix}-(\\d+)$`).exec(d.key);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `${prefix}-${max + 1}`;
}

// RN-40, RN-41
function createDemand(state, data, ctx) {
  const errs = {};
  const title = len(errs, 'title', data && data.title, 3, 120, 'Título');
  const wfId = (data && data.workflowId) || state.workspace.defaultWorkflowId;
  const wf = state.workflows.find((w) => w.id === wfId);
  if (!wf) errs.workflowId = 'Escolha um workflow.';
  else if (wf.archived) errs.workflowId = 'Workflow arquivado não aceita novas demandas.';
  else if (!latest(wf)) errs.workflowId = 'Este workflow ainda não tem versão publicada.';
  throwIf(errs);
  const v = latest(wf);
  const demand = {
    id: uid(), key: nextKey(state), title, createdAt: ctx.now(),
    workflow: { id: wf.id, version: v.number },
    phases: flatten(v.stages).map((f) => ({ phaseId: f.def.id, status: f.stageIndex === 0 ? 'ready' : 'locked', artifacts: [] })),
    currentStageId: v.stages[0].id, status: 'active',
  };
  state.demands.unshift(demand);
  addEvent(state, ctx, { type: 'demand.created', demandId: demand.id, text: `${demand.key} criada e fixada em ${wf.name} v${v.number}.` });
  return demand;
}

function missingInputs(demand, def, flat) {
  return (def.inputs || []).filter((i) => i.required).filter((i) => {
    const inst = demand.phases.find((p) => p.phaseId === i.phaseId);
    return !inst || inst.status !== 'approved';
  }).map((i) => (flat.find((f) => f.def.id === i.phaseId) || { def: { name: 'fase removida' } }).def.name);
}

// RN-42, RN-43, RN-56
function startRun(state, demandId, phaseId, ctx) {
  const x = phaseOf(state, demandId, phaseId);
  requireActive(x.demand);
  if (x.inst.status !== 'ready') throw new ActionError('INVALID_TRANSITION', `Só é possível executar uma fase pronta (estado atual: ${x.inst.status}).`);
  const conv = x.def.conversation;
  if (conv && conv.enabled && !(x.inst.conversation && x.inst.conversation.status === 'complete')) {
    throw new ActionError('INVALID_TRANSITION', `Conclua a conversa com o PO antes de gerar o artefato de ${x.def.name} (RN-73).`);
  }
  const miss = missingInputs(x.demand, x.def, x.flat);
  if (miss.length) throw new ActionError('INVALID_TRANSITION', `Entradas obrigatórias ainda não aprovadas: ${miss.join(', ')} (RN-43).`);
  const name = (rid) => (findAny(state.catalog, rid) || { name: rid }).name;
  const hasSkills = x.def.skills.length > 0;
  x.inst.status = 'running';
  x.inst.run = {
    startedAt: ctx.now(), progress: 0,
    steps: [{ kind: 'agent', refId: x.def.agent.id, name: name(x.def.agent.id), version: x.def.agent.version, status: 'running', progress: 0 }]
      .concat(x.def.skills.map((r, i) => ({ kind: 'skill', refId: r.id, name: name(r.id), version: r.version, status: i === 0 ? 'running' : 'queued', progress: 0 }))),
  };
  if (!hasSkills) x.inst.run.steps[0].status = 'running';
  addEvent(state, ctx, { type: 'phase.started', demandId, text: `${x.demand.key} · ${x.def.name}: execução iniciada (agente ${x.inst.run.steps[0].name}${hasSkills ? ` + ${x.def.skills.length} skill(s)` : ''}).` });
  ctx.effects.push({ type: 'run.start', demandId, phaseId, steps: x.inst.run.steps.length });
  return x;
}

function cancelRun(state, demandId, phaseId, ctx) {
  const x = phaseOf(state, demandId, phaseId);
  if (x.inst.status !== 'running') throw new ActionError('INVALID_TRANSITION', 'A fase não está em execução.');
  x.inst.status = 'ready';
  delete x.inst.run;
  addEvent(state, ctx, { type: 'phase.canceled', demandId, text: `${x.demand.key} · ${x.def.name}: execução cancelada; a fase voltou a pronta.` });
  ctx.effects.push({ type: 'run.stop', demandId, phaseId });
  return x;
}

/** RN-57: ao carregar, execuções interrompidas voltam a ready. */
function interruptRuns(state, ctx) {
  let n = 0;
  for (const d of state.demands) {
    for (const inst of d.phases) {
      if (inst.status !== 'running') continue;
      inst.status = 'ready';
      delete inst.run;
      n++;
      addEvent(state, ctx, { type: 'phase.interrupted', demandId: d.id, text: `${d.key}: execução interrompida (a extensão foi recarregada); a fase voltou a pronta.` });
    }
  }
  return n;
}

function render(tpl, vars) {
  return String(tpl).replace(/\{\{(\w+)\}\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}

function transcript(conversation) {
  if (!conversation || !conversation.messages || !conversation.messages.length) return '_Sem conversa registrada._';
  return conversation.messages.map((m) => (m.role === 'po' ? `**PO (${m.by}):** ${m.text}` : `**Agente:** ${m.text}`)).join('\n\n');
}

/**
 * `generated`: resultado do pipeline real ({ content, model, steps }) ou texto; sem ele, usa o template (modo simulado).
 */
function completeRun(state, demandId, phaseId, ctx, generatedIn) {
  const gen = generatedIn && typeof generatedIn === 'object' ? generatedIn : { content: generatedIn };
  const generated = gen.content;
  const x = phaseOf(state, demandId, phaseId);
  if (x.inst.status !== 'running') return null; // cancelada no meio do caminho
  const run = x.inst.run;
  run.finishedAt = ctx.now();
  run.progress = 100;
  run.steps.forEach((st) => { st.status = 'done'; st.progress = 100; });
  const agentName = run.steps[0].name;
  const skillNames = run.steps.slice(1).map((st) => st.name);
  const approver = state.workspace.roles.find((r) => r.id === x.def.approverRoleId);
  const content = render(x.def.artifact.template, {
    phase: x.def.name, demandKey: x.demand.key, demandTitle: x.demand.title, workflow: x.wf.name, version: x.version.number,
    agent: `${agentName} ${run.steps[0].version}`, skills: skillNames.join(', ') || 'nenhuma',
    date: new Date(run.finishedAt).toLocaleString('pt-BR'), guidance: x.def.guidance || '—', approver: approver ? approver.key : '—',
  });
  let finalContent = content;
  const type = artifacts.typeForPhase(state.catalog, x.def);
  if (type) { // modo simulado com tipo: o esqueleto já segue as seções do tipo
    finalContent = `# ${x.def.artifact.title} · ${x.demand.key}\n\n> Esqueleto simulado do tipo ${type.name} (sem modelo). Preencha cada seção.\n\n${type.sections.map((t) => `## ${t.title}\n\n_${t.guidance || (t.required ? 'Obrigatória.' : 'Opcional.')}_\n`).join('\n')}`;
  }
  const isConv = x.def.conversation && x.def.conversation.enabled;
  if (typeof generated === 'string' && generated.trim()) finalContent = generated.slice(0, 200 * 1024);
  else if (isConv) finalContent = `${content}\n## Conversa com o PO\n\n${transcript(x.inst.conversation)}\n`;
  const art = {
    id: uid(), version: x.inst.artifacts.length + 1, fileName: x.def.artifact.fileName, content: finalContent, createdAt: ctx.now(), state: 'draft',
    provenance: Object.assign({ workflowVersion: x.version.number, phaseKey: x.def.key, agent: agentName, skills: skillNames, simulated: !(typeof generated === 'string' && generated.trim()), model: typeof generated === 'string' && generated.trim() ? 'copilot' : undefined },
      gen.model ? { modelName: String(gen.model).slice(0, 80) } : {},
      gen.validation ? { validation: gen.validation } : {},
      Array.isArray(gen.steps) ? { pipeline: gen.steps.slice(0, 20).map((st) => ({ name: String(st.name).slice(0, 60), chars: Number(st.chars) || 0, ms: Number(st.ms) || 0 })) } : {}),
  };
  for (const a of x.inst.artifacts) if (a.state === 'draft') a.state = 'superseded';
  x.inst.artifacts.push(art);
  x.inst.status = 'review';
  addEvent(state, ctx, { type: 'phase.review', demandId, text: `${x.demand.key} · ${x.def.name}: artefato ${art.fileName} v${art.version} pronto para revisão.` });
  return art;
}

/** O pipeline real falhou (sem modelo, sem permissão, tempo esgotado…): a fase volta a pronta, sem artefato. */
function failRun(state, demandId, phaseId, ctx, reason) {
  const x = phaseOf(state, demandId, phaseId);
  if (x.inst.status !== 'running') return null;
  x.inst.status = 'ready';
  delete x.inst.run;
  addEvent(state, ctx, { type: 'phase.failed', demandId, text: `${x.demand.key} · ${x.def.name}: a execução falhou (${String(reason || 'erro desconhecido').slice(0, 200)}); a fase voltou a pronta.` });
  return x;
}

function closeStage(state, x, ctx) {
  const { demand, version } = x;
  const idx = version.stages.findIndex((st) => st.id === demand.currentStageId);
  const stage = version.stages[idx];
  if (!stage) return;
  const inst = (p) => demand.phases.find((i) => i.phaseId === p.id);
  const pending = stage.phases.filter((p) => !DONE(inst(p).status));
  if (pending.length) {
    addEvent(state, ctx, { type: 'stage.waiting', demandId: demand.id, text: `${demand.key} · ${x.def.name} concluída; estágio ${stage.name} aguardando: ${pending.map((p) => p.name).join(', ')}.` });
    return;
  }
  const next = version.stages[idx + 1];
  if (!next) {
    demand.status = 'done';
    demand.currentStageId = null;
    addEvent(state, ctx, { type: 'demand.done', demandId: demand.id, teams: true, text: `Conclusão: ${demand.key} · ${demand.title} foi concluída. Aviso para o time.` });
    return;
  }
  next.phases.forEach((p) => { inst(p).status = 'ready'; });
  demand.currentStageId = next.id;
  const roles = [...new Set(next.phases.map((p) => p.executorRoleId))];
  for (const rid of roles) {
    const phases = next.phases.filter((p) => p.executorRoleId === rid).map((p) => p.name).join(', ');
    addEvent(state, ctx, { type: 'handoff', demandId: demand.id, teams: true, text: `Handoff ${demand.key}: estágio ${stage.name} concluído → para ${roleLabel(state, rid)}: ${phases} pronta(s).` });
  }
}

// RN-44
function approve(state, demandId, phaseId, ctx) {
  const x = phaseOf(state, demandId, phaseId);
  requireActive(x.demand);
  const art = x.inst.artifacts[x.inst.artifacts.length - 1];
  if (x.inst.status !== 'review' || !art || art.state !== 'draft') throw new ActionError('INVALID_TRANSITION', 'Só é possível aprovar uma fase em revisão com artefato em rascunho.');
  const by = currentMemberName(state);
  art.state = 'approved';
  art.decision = { by, at: ctx.now(), note: '' };
  x.inst.status = 'approved';
  addEvent(state, ctx, { type: 'phase.approved', demandId, teams: true, text: `Aprovação: ${x.demand.key} · ${x.def.name} aprovada por ${by}. Para ${roleLabel(state, x.def.executorRoleId)}.` });
  closeStage(state, x, ctx);
  return x;
}

// RN-45
function reject(state, demandId, phaseId, note, ctx) {
  const x = phaseOf(state, demandId, phaseId);
  requireActive(x.demand);
  const errs = {};
  const text = len(errs, 'note', note, 3, 500, 'Nota da rejeição');
  throwIf(errs);
  const art = x.inst.artifacts[x.inst.artifacts.length - 1];
  if (x.inst.status !== 'review' || !art || art.state !== 'draft') throw new ActionError('INVALID_TRANSITION', 'Só é possível rejeitar uma fase em revisão.');
  const by = currentMemberName(state);
  art.state = 'rejected';
  art.decision = { by, at: ctx.now(), note: text };
  x.inst.status = 'ready';
  delete x.inst.run;
  addEvent(state, ctx, { type: 'phase.rejected', demandId, teams: true, text: `Rejeição: ${x.demand.key} · ${x.def.name} rejeitada por ${by}: "${text}". Para ${roleLabel(state, x.def.executorRoleId)}; só esta fase volta a pronta.` });
  return x;
}

// RN-46
function skip(state, demandId, phaseId, reason, ctx) {
  const x = phaseOf(state, demandId, phaseId);
  requireActive(x.demand);
  if (!x.def.optional) throw new ActionError('INVALID_TRANSITION', 'Só fases opcionais podem ser puladas.');
  if (x.inst.status !== 'ready') throw new ActionError('INVALID_TRANSITION', 'Só é possível pular uma fase pronta.');
  const errs = {};
  const text = len(errs, 'reason', reason, 3, 500, 'Justificativa');
  throwIf(errs);
  x.inst.status = 'skipped';
  x.inst.skippedReason = text;
  delete x.inst.run;
  addEvent(state, ctx, { type: 'phase.skipped', demandId, text: `${x.demand.key} · ${x.def.name} pulada por ${currentMemberName(state)}: "${text}".` });
  closeStage(state, x, ctx);
  return x;
}

/** Recalcula estágio atual e status a partir das fases (usado ao ler do Git, onde não são gravados). */
function recompute(state, demand) {
  let ctxw;
  try { ctxw = context(state, demand); } catch (e) { return demand; }
  const inst = (p) => demand.phases.find((i) => i.phaseId === p.id) || { status: 'locked' };
  const open = ctxw.version.stages.find((st) => st.phases.some((p) => !DONE(inst(p).status)));
  demand.currentStageId = open ? open.id : null;
  demand.status = open ? 'active' : 'done';
  return demand;
}

function findArtifact(state, demandId, artifactId) {
  const demand = findDemand(state, demandId);
  for (const inst of demand.phases) {
    const a = inst.artifacts.find((x) => x.id === artifactId);
    if (a) return { demand, inst, artifact: a };
  }
  throw new ActionError('NOT_FOUND', 'Artefato não encontrado.');
}

function demandProgress(demand) {
  const done = demand.phases.filter((p) => DONE(p.status)).length;
  return { done, total: demand.phases.length, pct: demand.phases.length ? Math.round((done / demand.phases.length) * 100) : 0 };
}

module.exports = {
  DONE, findDemand, context, phaseOf, createDemand, startRun, cancelRun, interruptRuns, completeRun, failRun, approve, reject, skip,
  findArtifact, demandProgress, missingInputs, nextKey, roleLabel, transcript, recompute,
};
