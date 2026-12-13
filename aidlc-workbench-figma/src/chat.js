'use strict';
// Participante @aidlc do chat do Copilot: discovery conversacional com o PO (RN-73), status,
// abrir e editar artefatos. Usa o modelo escolhido no chat; sem modelo, segue o roteiro da fase.
const vscode = require('vscode');
const { flatten } = require('./core/workflow');
const co = require('./core/collab');
const perm = require('./core/permissions');
const { complete } = require('./copilot');

const KEY_IN_TEXT = /\b([A-Z][A-Z0-9]{1,9}-\d{1,6})\b/;
const STATUS_PT = { locked: 'bloqueada', ready: 'pronta', running: 'executando', review: 'em revisão', approved: 'aprovada', skipped: 'pulada' };
const DONE_WORDS = /^\s*(concluir|finalizar|encerrar|pronto|é isso|e isso|terminamos)\s*[.!]?\s*$/i;

function versionOf(state, d) {
  const wf = state.workflows.find((w) => w.id === d.workflow.id);
  return { wf, version: wf && wf.versions.find((v) => v.number === d.workflow.version) };
}

function resolveDemand(state, text, host, filter) {
  const m = KEY_IN_TEXT.exec(text || '');
  if (m) return state.demands.find((d) => d.key === m[1]) || null;
  const focused = state.demands.find((d) => d.id === host.focusedDemandId);
  if (focused && (!filter || filter(focused))) return focused;
  const list = filter ? state.demands.filter(filter) : [];
  return list.length === 1 ? list[0] : (focused || null);
}

function phases(state, d) {
  const { version } = versionOf(state, d);
  return version ? flatten(version.stages).map((f) => ({ def: f.def, stage: f.stage, inst: d.phases.find((i) => i.phaseId === f.def.id) })) : [];
}

function convPhase(state, d) {
  return phases(state, d).find((p) => p.def.conversation && p.def.conversation.enabled && p.inst && p.inst.status === 'ready') || null;
}

function phaseByText(state, d, text) {
  const t = (text || '').toLowerCase();
  const all = phases(state, d).filter((p) => p.inst && p.inst.artifacts.length);
  return all.find((p) => t.includes(p.def.key.toLowerCase()) || t.includes(p.def.name.toLowerCase()))
    || all.find((p) => p.inst.status === 'review') || all[all.length - 1] || null;
}

const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function strip(text, d) { return (text || '').replace(d ? d.key : /$^/, '').trim(); }

function lockText(state, d, phaseId) {
  const l = co.activeLock(state, d.id, phaseId, new Date().toISOString());
  return l ? ` · ✎ ${l.memberName} editando até ${new Date(l.expiresAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '';
}

function register(context, host) {
  const participant = vscode.chat.createChatParticipant('aidlcFig.chat', async (request, chatContext, stream, token) => {
    const engine = host.engine;
    const state = engine.state;
    if (!state) { stream.markdown('O estado do AI-DLC está inválido. Abra a extensão para restaurar.'); return {}; }
    if (!state.workspace.setupCompletedAt) {
      stream.markdown('Antes de usar o `@aidlc`, cadastre a squad na extensão.');
      stream.button({ command: 'aidlcFig.openPanel', title: 'Cadastrar squad' });
      return {};
    }
    const cmd = request.command || '';
    if (!engine.connected && cmd !== 'status') {
      stream.markdown(`O repositório Git da squad${state.workspace.repo ? ` (\`${state.workspace.repo}\`)` : ''} ainda não está conectado. Conversas, demandas e artefatos só são registrados depois de conectar, para nada ficar só nesta máquina.`);
      stream.button({ command: 'aidlcFig.connectRepo', title: 'Conectar ao repositório' });
      return {};
    }
    try {
      if (cmd === 'status') return status(state, engine, stream, request.prompt, host);
      if (cmd === 'abrir') return await openCmd(state, stream, request.prompt, host);
      if (cmd === 'editar') return await editCmd(state, stream, request, host, token);
      if (cmd === 'discovery') return await discovery(stream, request, host, token);
      // Sem comando: continua a conversa de discovery se houver uma aberta; senão, ajuda.
      const d = resolveDemand(state, request.prompt, host, (x) => !!convPhase(state, x));
      const cp = d && convPhase(state, d);
      if (cp && cp.inst.conversation && cp.inst.conversation.status !== 'complete' && cp.inst.conversation.messages.length) return await discovery(stream, request, host, token);
      return help(state, stream, host);
    } catch (e) {
      stream.markdown(`**Não foi possível concluir:** ${e.message}`);
      return {};
    }
  });
  participant.iconPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'icon.svg');
  participant.followupProvider = {
    provideFollowups(result) {
      if (result && result.metadata && result.metadata.demandKey && result.metadata.kind === 'discovery') {
        return [{ prompt: `${result.metadata.demandKey} concluir`, label: 'Concluir a conversa', command: 'discovery' }];
      }
      return [];
    },
  };
  context.subscriptions.push(participant);
}

function help(state, stream, host) {
  stream.markdown([
    '**@aidlc** trabalha com as demandas da squad, que ficam versionadas no repositório Git.',
    '',
    '- `/discovery PIX-201`: conversa guiada com o PO para completar o Discovery. Responda às perguntas; quando o roteiro estiver coberto, conclua e gere a história.',
    '- `/status`: estágio e fase de cada demanda, travas e sincronização.',
    '- `/abrir PIX-200 quality`: abre o artefato no editor (arquivo real do repositório).',
    '- `/editar PIX-200 inclua cenário de timeout`: o Copilot reescreve o artefato com trava; você revisa e salva para publicar a nova versão.',
    '',
    'Você também pode abrir qualquer arquivo em `.aidlc/demands/<ID>/artefatos/` e pedir mudanças ao Copilot (Edits/Agent). Ao começar a editar, a extensão pega a trava; ao salvar (Ctrl+S), vira uma nova versão para revisão.',
  ].join('\n'));
  if (!host.engine.connected) stream.markdown('\n\n> O repositório ainda não está conectado: as mudanças ficam só nesta máquina.');
  return {};
}

function status(state, engine, stream, prompt, host) {
  const only = KEY_IN_TEXT.exec(prompt || '');
  const ds = state.demands.filter((d) => (only ? d.key === only[1] : d.status === 'active'));
  const r = engine.info;
  stream.markdown(engine.connected
    ? `Repositório conectado${r.lastSync ? `, última sincronização às ${new Date(r.lastSync).toLocaleTimeString('pt-BR')}` : ''}${r.pendingPush ? ' · **push pendente**' : ''}${r.lastError ? ` · ⚠ ${r.lastError}` : ''}.\n\n`
    : 'Repositório não conectado (somente local).\n\n');
  if (!ds.length) { stream.markdown('Nenhuma demanda ativa.'); return {}; }
  for (const d of ds) {
    const { wf, version } = versionOf(state, d);
    const st = version && version.stages.find((s) => s.id === d.currentStageId);
    stream.markdown(`### ${d.key} · ${d.title}\n${wf ? wf.name : ''} v${d.workflow.version} · ${d.status === 'done' ? 'concluída' : `estágio **${st ? st.name : '?'}**`}\n\n`);
    for (const p of phases(state, d)) {
      if (!p.inst || p.inst.status === 'locked') continue;
      const last = p.inst.artifacts[p.inst.artifacts.length - 1];
      stream.markdown(`- ${p.def.name}: ${STATUS_PT[p.inst.status]}${last ? ` · ${last.fileName} v${last.version}` : ''}${lockText(state, d, p.def.id)}\n`);
    }
  }
  void host;
  return {};
}

async function openCmd(state, stream, prompt, host) {
  const d = resolveDemand(state, prompt, host);
  if (!d) { stream.markdown('Diga qual demanda, por exemplo `/abrir PIX-200`.'); return {}; }
  const p = phaseByText(state, d, strip(prompt, d));
  if (!p) { stream.markdown(`${d.key} ainda não tem artefatos.`); return {}; }
  const uri = await host.openArtifactFile(d.id, p.def.id);
  stream.markdown(`Abri **${p.def.name}** de ${d.key}${lockText(state, d, p.def.id)}.`);
  if (uri) stream.reference(uri);
  stream.markdown('\n\nAo começar a editar, a extensão pega a trava (2 h). Salve com Ctrl+S para publicar a nova versão para revisão.');
  return {};
}

async function editCmd(state, stream, request, host, token) {
  const d = resolveDemand(state, request.prompt, host);
  if (!d) { stream.markdown('Diga a demanda e o que mudar, por exemplo `/editar PIX-200 inclua cenário de timeout`.'); return {}; }
  const p = phaseByText(state, d, strip(request.prompt, d));
  if (!p) { stream.markdown(`${d.key} ainda não tem artefatos para editar.`); return {}; }
  const instruction = strip(request.prompt, d).replace(new RegExp(`(${esc(p.def.key)}|${esc(p.def.name)})`, 'i'), '').trim();
  if (instruction.length < 3) { stream.markdown('Diga o que mudar no artefato.'); return {}; }
  const pe = perm.check(state, p.def, 'execute');
  if (!pe.ok) { stream.markdown(`**Não foi possível editar:** ${pe.reason}`); return {}; }
  stream.progress(`Pegando a trava de ${p.def.name}…`);
  const lock = await host.act('artifact.lock', { demandId: d.id, phaseId: p.def.id });
  if (!lock.ok) { stream.markdown(`**Não foi possível editar:** ${lock.error.message}`); return {}; }
  const last = p.inst.artifacts[p.inst.artifacts.length - 1];
  stream.progress('Reescrevendo com o Copilot…');
  const text = await complete(request.model, [
    `Você edita o artefato "${p.def.artifact.title}" da demanda ${d.key} (${d.title}) no ciclo AI-DLC.`,
    `Pedido de alteração: ${instruction}`,
    'Aplique só o que foi pedido e preserve o restante. Responda somente com o Markdown completo do artefato, sem comentários.',
    '--- ARTEFATO ATUAL ---', last.content,
  ].join('\n\n'), token);
  const content = text.replace(/^```(?:markdown|md)?\n([\s\S]*)\n```$/m, '$1');
  const uri = await host.applyToArtifact(d.id, p.def.id, content);
  stream.markdown(`Apliquei a alteração em **${p.def.artifact.fileName}** (ainda não salvo). Revise no editor e salve (Ctrl+S) para publicar a v${last.version + 1} para revisão de ${p.def.approverRoleId ? 'quem aprova a fase' : 'aprovação'}. Para desistir, use **Liberar trava** no título do editor.`);
  if (uri) stream.reference(uri);
  return {};
}

async function nextQuestion(model, def, conv, d, token) {
  const answered = conv.messages.filter((m) => m.role === 'po').length;
  const script = def.conversation.questions || [];
  if (!model) {
    if (answered >= script.length) return { done: true, text: 'Cobrimos todas as perguntas do roteiro.' };
    return { done: false, text: script[answered] };
  }
  const prompt = [
    `Você é o agente de discovery do ciclo AI-DLC, conversando com o PO sobre a demanda ${d.key}: "${d.title}".`,
    `Objetivo: reunir informações para escrever a história de usuário com critérios de aceite. Orientação da fase: ${def.guidance}`,
    `Roteiro que precisa ser coberto:\n${script.map((q, i) => `${i + 1}. ${q}`).join('\n')}`,
    `Conversa até agora:\n${conv.messages.length ? conv.messages.map((m) => `${m.role === 'po' ? 'PO' : 'Agente'}: ${m.text}`).join('\n') : '(ainda não começou)'}`,
    'Faça UMA próxima pergunta, curta e específica, em português do Brasil: aprofunde a última resposta se ela for vaga, ou avance para um item do roteiro ainda não coberto.',
    `Se todos os itens do roteiro já tiverem resposta suficiente${answered < 3 ? ' (e o PO já tiver respondido ao menos 3 vezes)' : ''}, responda começando com "PRONTO:" seguido de um resumo em até 5 tópicos do que foi entendido.`,
    'Responda só com a pergunta (ou com PRONTO: e o resumo).',
  ].join('\n\n');
  const text = await complete(model, prompt, token);
  if (/^PRONTO:/i.test(text) && answered >= 3) return { done: true, text: text.replace(/^PRONTO:\s*/i, '') };
  return { done: false, text: text.replace(/^PRONTO:\s*/i, '') };
}

async function discovery(stream, request, host, token) {
  const engine = host.engine;
  let state = engine.state;
  const d0 = resolveDemand(state, request.prompt, host, (x) => !!convPhase(state, x));
  if (!d0) {
    const open = state.demands.filter((x) => convPhase(state, x)).map((x) => x.key);
    stream.markdown(open.length ? `Qual demanda? Abertas para conversa: ${open.map((k) => `\`${k}\``).join(', ')}. Ex.: \`/discovery ${open[0]}\`.` : 'Nenhuma demanda tem fase de discovery pronta para conversa. Crie uma demanda ou devolva o Discovery.');
    return {};
  }
  const cp = convPhase(state, d0);
  if (!cp) {
    stream.markdown(`${d0.key} não tem fase conversacional pronta (ela pode já ter sido executada; para complementar, devolva a fase no lifecycle).`);
    return {};
  }
  const ids = { demandId: d0.id, phaseId: cp.def.id };
  const pe = perm.check(state, cp.def, 'execute'); // RN-86: a conversa é do papel executor (PO no padrão)
  if (!pe.ok) { stream.markdown(`**${d0.key}:** ${pe.reason} Peça para quem tem o papel conduzir a conversa; você acompanha pelo lifecycle.`); return {}; }
  let conv = cp.inst.conversation || { status: 'open', messages: [] };
  const said = strip(request.prompt, d0);

  if (conv.status === 'complete') {
    if (/reabrir|complementar/i.test(said)) {
      const r = await host.act('discovery.reopen', ids);
      if (!r.ok) { stream.markdown(r.error.message); return {}; }
      conv = engine.state.demands.find((x) => x.id === d0.id).phases.find((i) => i.phaseId === cp.def.id).conversation;
    } else {
      stream.markdown(`A conversa de ${d0.key} já foi concluída (${conv.messages.filter((m) => m.role === 'po').length} respostas do PO).`);
      stream.button({ command: 'aidlcFig.runPhase', arguments: [d0.id, cp.def.id], title: `Gerar ${cp.def.artifact.title}` });
      stream.markdown('\n\nPara complementar, escreva `/discovery ' + d0.key + ' reabrir`.');
      return {};
    }
  }

  if (said && DONE_WORDS.test(said)) {
    const r = await host.act('discovery.complete', ids);
    if (!r.ok) { stream.markdown(r.error.message); return { metadata: { demandKey: d0.key, kind: 'discovery' } }; }
    stream.markdown(`Conversa de **${d0.key}** concluída e registrada no repositório. Agora o agente pode gerar a história a partir dela.`);
    stream.button({ command: 'aidlcFig.runPhase', arguments: [d0.id, cp.def.id], title: `Gerar ${cp.def.artifact.title}` });
    return {};
  }

  if (said && conv.messages.length) {
    const r = await host.act('discovery.answer', { ...ids, text: said });
    if (!r.ok) { stream.markdown(`**Não registrei a resposta:** ${r.error.message}`); return {}; }
  } else if (said && !conv.messages.length) {
    // Primeira mensagem já com contexto: registra como fala do PO antes da primeira pergunta.
    const r = await host.act('discovery.answer', { ...ids, text: said });
    if (!r.ok) { stream.markdown(`**Não registrei a resposta:** ${r.error.message}`); return {}; }
  }
  state = engine.state;
  const inst = state.demands.find((x) => x.id === d0.id).phases.find((i) => i.phaseId === cp.def.id);
  conv = inst.conversation || { status: 'open', messages: [] };
  if (!conv.messages.length) stream.markdown(`Vamos completar o **Discovery de ${d0.key}** · _${d0.title}_. Vou fazer algumas perguntas; responda aqui mesmo. Quando quiser encerrar, escreva **concluir**.\n\n`);

  stream.progress('Pensando na próxima pergunta…');
  let q;
  try { q = await nextQuestion(request.model, cp.def, conv, d0, token); } catch (e) { q = await nextQuestion(null, cp.def, conv, d0, token); }
  const n = conv.messages.filter((m) => m.role === 'po').length;
  if (q.done) {
    stream.markdown(`**Resumo do que entendi:**\n\n${q.text}\n\nSe estiver certo, conclua a conversa e gere a história.`);
    stream.button({ command: 'aidlcFig.discoveryComplete', arguments: [d0.id, cp.def.id], title: 'Concluir conversa' });
    return { metadata: { demandKey: d0.key, kind: 'discovery' } };
  }
  const r = await host.act('discovery.ask', { ...ids, text: q.text });
  if (!r.ok) { stream.markdown(r.error.message); return {}; }
  stream.markdown(`**${q.text}**`);
  stream.markdown(`\n\n_${n} resposta(s) registradas${n >= co.minAnswers(cp.def) ? ' · já é possível concluir' : ''}. Responda com \`@aidlc\` em seguida._`);
  return { metadata: { demandKey: d0.key, kind: 'discovery' } };
}

module.exports = { register };
