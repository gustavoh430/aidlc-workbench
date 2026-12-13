'use strict';
// Uso do modelo do Copilot (vscode.lm): geração de artefatos e perguntas do discovery.
// Sem Copilot (ou sem consentimento), tudo devolve null e a extensão segue com template/roteiro.
const vscode = require('vscode');
const lc = require('./core/lifecycle');

async function pickModel(preferred) {
  if (preferred) return preferred;
  try {
    const models = await vscode.lm.selectChatModels({ vendor: 'copilot' });
    return models[0] || null;
  } catch (e) { return null; }
}

async function complete(model, prompt, token) {
  try {
    return await send(model, prompt, token);
  } catch (e) {
    // O modelo escolhido no chat pode não estar disponível para extensões: tenta um modelo do Copilot.
    const alt = await pickModel();
    if (!alt || alt === model) throw e;
    return send(alt, prompt, token);
  }
}

async function send(model, prompt, token) {
  if (!model) throw new Error('Nenhum modelo de linguagem disponível.');
  const res = await model.sendRequest([vscode.LanguageModelChatMessage.User(prompt)], {}, token);
  let out = '';
  for await (const chunk of res.text) out += chunk;
  return out.trim();
}

function inputsText(x) {
  const parts = [];
  for (const inp of x.def.inputs || []) {
    const inst = x.demand.phases.find((i) => i.phaseId === inp.phaseId);
    const f = x.flat.find((y) => y.def.id === inp.phaseId);
    const art = inst && inst.artifacts.filter((a) => a.state === 'approved').pop();
    if (art && f) parts.push(`### Entrada: ${f.def.name} (${art.fileName} v${art.version})\n\n${art.content.slice(0, 12000)}`);
  }
  return parts.join('\n\n') || '_Sem entradas aprovadas._';
}

/** Gera o conteúdo do artefato de uma fase. Devolve null se não houver modelo. */
async function generateArtifact(state, demandId, phaseId) {
  if (vscode.workspace.getConfiguration('aidlcFig').get('copilotGeneration') === false) return null;
  const model = await pickModel();
  if (!model) return null;
  const x = lc.phaseOf(state, demandId, phaseId);
  const agent = state.catalog.agents.find((a) => a.id === x.def.agent.id);
  const skills = x.def.skills.map((s) => state.catalog.skills.find((k) => k.id === s.id)).filter(Boolean);
  const isConv = x.def.conversation && x.def.conversation.enabled;
  const prompt = [
    `Você é o agente "${agent ? agent.name : x.def.agent.id}" do ciclo AI-DLC. ${agent && agent.description ? agent.description : ''}`,
    `Fase: ${x.def.name}. Demanda ${x.demand.key}: ${x.demand.title}.`,
    `Orientação da fase: ${x.def.guidance}`,
    skills.length ? `Aplique, nesta ordem, as skills: ${skills.map((s) => `${s.name}${s.description ? ` (${s.description})` : ''}`).join('; ')}.` : '',
    isConv ? `Conversa com o PO (fonte principal):\n\n${lc.transcript(x.inst.conversation)}` : '',
    `Artefatos de entrada:\n\n${inputsText(x)}`,
    `Produza o artefato "${x.def.artifact.title}" (${x.def.artifact.fileName}) em Markdown, em português do Brasil.`,
    isConv ? 'Inclua: contexto, história de usuário no formato "Como <persona>, quero <ação>, para <benefício>", critérios de aceite em Dado/Quando/Então, regras de negócio, fora de escopo, riscos e perguntas em aberto. Não invente fatos que o PO não disse; marque suposições como tal.' : '',
    `Comece com "# ${x.def.artifact.title} · ${x.demand.key}". Responda somente com o Markdown do artefato.`,
  ].filter(Boolean).join('\n\n');
  const cts = new vscode.CancellationTokenSource();
  const timer = setTimeout(() => cts.cancel(), 85000);
  try {
    const text = await complete(model, prompt, cts.token);
    return text.replace(/^```(?:markdown|md)?\n([\s\S]*)\n```$/m, '$1') || null;
  } catch (e) {
    return null;
  } finally { clearTimeout(timer); cts.dispose(); }
}

module.exports = { pickModel, complete, generateArtifact };
