'use strict';
// Pipeline real de uma fase: o agente escreve o rascunho e cada skill, na ordem do workflow, revisa o resultado.
// Tudo roda no modelo de linguagem da máquina (GitHub Copilot via vscode.lm). Nada é simulado aqui.
const lc = require('./core/lifecycle');
const { instructionsOf } = require('./core/instructions');
const art = require('./core/artifacts');

const STEP_TIMEOUT_MS = 3 * 60 * 1000;
const INPUT_MAX = 20000;   // caracteres por artefato de entrada
const CONV_MAX = 30000;

/** Mensagens de entrada da fase: demanda, orientação, conversa com o PO e artefatos aprovados. */
function phaseContext(x) {
  const parts = [
    `## Demanda\n${x.demand.key} · ${x.demand.title}`,
    `## Fase\n${x.def.name} (workflow ${x.wf.name} v${x.version.number})`,
    x.def.guidance ? `## Orientação da fase\n${x.def.guidance}` : '',
  ];
  if (x.def.conversation && x.def.conversation.enabled) parts.push(`## Conversa com o PO (fonte principal)\n${lc.transcript(x.inst.conversation).slice(0, CONV_MAX)}`);
  const inputs = [];
  for (const inp of x.def.inputs || []) {
    const inst = x.demand.phases.find((i) => i.phaseId === inp.phaseId);
    const f = x.flat.find((y) => y.def.id === inp.phaseId);
    const art = inst && inst.artifacts.filter((a) => a.state === 'approved').pop();
    if (art && f) inputs.push(`### ${f.def.name} · ${art.fileName} v${art.version} (aprovado)\n\n${art.content.slice(0, INPUT_MAX)}`);
  }
  parts.push(`## Artefatos de entrada\n${inputs.join('\n\n') || '_Sem entradas aprovadas._'}`);
  return parts.filter(Boolean).join('\n\n');
}

const sectionList = (secs) => secs.map((t) => `- "## ${t.title}"${t.required ? ' (obrigatória)' : ' (opcional)'}${t.guidance ? `: ${t.guidance}` : ''}`).join('\n');

function outputSpec(x, skills, type) {
  const outs = [...new Set(skills.flatMap((s) => s.outputs || []))];
  return [
    `## Artefato de saída\n- Título: ${x.def.artifact.title}\n- Arquivo: ${x.def.artifact.fileName}\n- Formato: Markdown, em português do Brasil.`,
    type ? `- Tipo: ${type.name}. Use exatamente estas seções de nível 2, nesta ordem:\n${sectionList(type.sections)}` : '',
    !type && outs.length ? `- O artefato deve cobrir: ${outs.join(', ')}.` : '',
    `- Comece com "# ${x.def.artifact.title} · ${x.demand.key}".`,
    '- Não invente fatos ausentes das entradas: marque suposições como "(suposição)" e registre perguntas em aberto.',
    '- Responda somente com o Markdown do artefato, sem comentários antes ou depois.',
  ].filter(Boolean).join('\n');
}

/** Monta a lista de passos com os prompts (exportado para testes). */
function buildSteps(state, x) {
  const agent = state.catalog.agents.find((a) => a.id === x.def.agent.id) || { key: '', name: x.def.agent.id };
  const skills = x.def.skills.map((r) => state.catalog.skills.find((k) => k.id === r.id)).filter(Boolean);
  const type = art.typeForPhase(state.catalog, x.def);
  const persona = `# Você é o agente "${agent.name}" do ciclo AI-DLC\n\n${instructionsOf('agent', agent)}`;
  const context = phaseContext(x);
  const spec = outputSpec(x, skills, type);
  const steps = [{
    kind: 'agent', name: agent.name, model: agent.model || null,
    messages: (draft) => [persona, `${context}\n\n${spec}\n\nEscreva o artefato completo.`],
  }];
  for (const sk of skills) {
    const io = [sk.inputs && sk.inputs.length ? `Entradas esperadas: ${sk.inputs.join(', ')}.` : '', sk.outputs && sk.outputs.length ? `Saídas esperadas: ${sk.outputs.join(', ')}.` : ''].filter(Boolean).join(' ');
    const own = art.skillSectionsFor(sk, type);
    if (own.length) { // skill dona de seções: reescreve só elas; o resto do artefato não muda
      steps.push({
        kind: 'skill', name: sk.name, model: agent.model || null, sections: own,
        messages: (draft) => [persona, `${context}\n\n# Skill a aplicar agora: ${sk.name}\n\n${instructionsOf('skill', sk)}${io ? `\n\n${io}` : ''}\n\n# Rascunho atual do artefato\n\n${draft}\n\n# O que devolver\nEsta skill é responsável somente por estas seções do tipo ${type.name}:\n${sectionList(own)}\n\nEscreva ou reescreva apenas essas seções, cada uma começando pelo título de nível 2 exatamente como acima, em português do Brasil. Use o restante do rascunho como contexto, sem repeti-lo. Não invente fatos: marque suposições como "(suposição)". Responda somente com o Markdown dessas seções.`],
      });
      continue;
    }
    steps.push({
      kind: 'skill', name: sk.name, model: agent.model || null,
      messages: (draft) => [persona, `${context}\n\n# Skill a aplicar agora: ${sk.name}\n\n${instructionsOf('skill', sk)}${io ? `\n\n${io}` : ''}\n\n# Rascunho atual do artefato\n\n${draft}\n\n${spec}\n- Aplique a skill ao rascunho e devolva o artefato COMPLETO revisado (não só as mudanças). Mantenha o que já estava correto.`],
    });
  }
  const repair = (draft, missing) => [persona, `${context}\n\n# Rascunho atual do artefato\n\n${draft}\n\n# Correção\nO artefato do tipo ${type.name} está sem conteúdo nestas seções obrigatórias:\n${sectionList(missing)}\n\nEscreva apenas essas seções, cada uma começando pelo título de nível 2 exatamente como acima. Se a informação não existir nas entradas, escreva o que se sabe, marque suposições e liste a pergunta em aberto. Responda somente com o Markdown dessas seções.`];
  return { agent, skills, steps, type, repair };
}

const stripFence = (t) => String(t || '').trim().replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/, '$1').trim();

/**
 * Executa a fase. `llm` = { pickModel(family), stream(model, messages, onChars, isCanceled, timeoutMs) }.
 * Lança Error com mensagem legível quando não há modelo, a permissão foi negada, o tempo esgotou ou foi cancelada.
 */
async function runPhase(llm, state, demandId, phaseId, hooks) {
  const x = lc.phaseOf(state, demandId, phaseId);
  const { steps, type, repair } = buildSteps(state, x);
  steps.forEach((st, i) => hooks.onStep(i, i === 0 ? 'running' : 'queued', 0));
  const model = await llm.pickModel(steps[0].model);
  if (!model) throw new Error('nenhum modelo do Copilot disponível nesta máquina. Entre no GitHub Copilot no VS Code ou desligue "aidlcFig.copilotGeneration" para usar o template simulado');
  let draft = '';
  const trace = [];
  for (let i = 0; i < steps.length; i++) {
    if (hooks.isCanceled()) throw new Error('cancelada');
    const st = steps[i];
    hooks.onStep(i, 'running', 1);
    const expected = Math.max(3000, draft.length || 4000);
    const t0 = Date.now();
    const text = stripFence(await llm.stream(model, st.messages(draft), (chars) => hooks.onStep(i, 'running', Math.min(95, 1 + (chars / expected) * 94)), hooks.isCanceled, STEP_TIMEOUT_MS));
    if (!text) throw new Error(`o modelo devolveu uma resposta vazia no passo "${st.name}"`);
    draft = st.sections ? art.mergeSections(draft, text, type) : text;
    trace.push({ name: st.name, chars: text.length, ms: Date.now() - t0 });
    if (i < steps.length - 1) hooks.onStep(i, 'done', 100);
  }
  // Validação do contrato do tipo: seções obrigatórias presentes e preenchidas; uma rodada de correção se faltar.
  let validation = art.validate(draft, type);
  if (!validation.ok && !hooks.isCanceled()) {
    const last = steps.length - 1;
    hooks.onStep(last, 'running', 97);
    const missing = type.sections.filter((t) => validation.missing.includes(t.title));
    const t0 = Date.now();
    const text = stripFence(await llm.stream(model, repair(draft, missing), () => {}, hooks.isCanceled, STEP_TIMEOUT_MS));
    if (text) draft = art.mergeSections(draft, text, type);
    trace.push({ name: 'Correção de seções', chars: text.length, ms: Date.now() - t0 });
    validation = art.validate(draft, type);
  }
  hooks.onStep(steps.length - 1, 'done', 100);
  return {
    content: draft, model: model.name || model.family || model.id || 'copilot', steps: trace,
    validation: type ? { typeKey: type.key, typeName: type.name, ok: validation.ok, missing: validation.missing, checked: validation.checked } : null,
  };
}

module.exports = { runPhase, buildSteps, phaseContext, stripFence };
