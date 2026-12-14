'use strict';
// Acesso ao modelo de linguagem da máquina (GitHub Copilot via vscode.lm): usado pelo pipeline das fases e pelo chat.
const vscode = require('vscode');

const JUSTIFICATION = 'O AI-DLC Workbench executa os agentes e skills da fase com o modelo do Copilot para gerar os artefatos.';

function config() { return vscode.workspace.getConfiguration('aidlcFig'); }

/** Pipeline real ligado? (configuração "aidlcFig.copilotGeneration"; padrão: sim). */
function enabled() { return config().get('copilotGeneration') !== false; }

/** Escolhe o modelo: a família pedida (agente ou configuração "aidlcFig.model"); senão o primeiro do Copilot. */
async function pickModel(family) {
  const want = family || config().get('model') || '';
  try {
    if (want) {
      const m = await vscode.lm.selectChatModels({ vendor: 'copilot', family: want });
      if (m.length) return m[0];
    }
    const models = await vscode.lm.selectChatModels({ vendor: 'copilot' });
    return models[0] || null;
  } catch (e) { return null; }
}

/** Traduz os erros do vscode.lm em mensagens que o usuário entende. */
function explain(e) {
  const code = e && (e.code || e.name || '');
  const msg = (e && e.message) || String(e);
  if (/NoPermissions/i.test(code) || /permission|consent/i.test(msg)) return 'o uso do Copilot por esta extensão não foi permitido. Rode a fase de novo e clique em "Permitir" no aviso do VS Code';
  if (/Blocked/i.test(code) || /rate|quota|limit/i.test(msg)) return `o Copilot recusou o pedido (limite de uso ou bloqueio): ${msg}`;
  if (/NotFound/i.test(code)) return 'o modelo escolhido não está disponível. Ajuste o modelo do agente ou "aidlcFig.model"';
  if (/cancel/i.test(msg)) return 'cancelada';
  return msg;
}

/** Envia as mensagens e acumula a resposta em streaming. Cancela por tempo ou a pedido. */
async function stream(model, messages, onChars, isCanceled, timeoutMs) {
  const cts = new vscode.CancellationTokenSource();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; cts.cancel(); }, timeoutMs || 180000);
  const poll = setInterval(() => { if (isCanceled && isCanceled()) cts.cancel(); }, 400);
  try {
    const msgs = messages.map((t) => vscode.LanguageModelChatMessage.User(t));
    const res = await model.sendRequest(msgs, { justification: JUSTIFICATION }, cts.token);
    let out = '';
    for await (const chunk of res.text) { out += chunk; if (onChars) onChars(out.length); }
    if (timedOut) throw new Error('tempo esgotado esperando o modelo');
    return out;
  } catch (e) {
    if (timedOut) throw new Error(`tempo esgotado esperando o modelo (${Math.round((timeoutMs || 180000) / 1000)} s)`);
    if (isCanceled && isCanceled()) throw new Error('cancelada');
    throw new Error(explain(e));
  } finally { clearTimeout(timer); clearInterval(poll); cts.dispose(); }
}

/** Uma chamada simples (chat do discovery). Tenta outro modelo do Copilot se o escolhido falhar. */
async function complete(model, prompt, token) {
  const send = async (m) => {
    const res = await m.sendRequest([vscode.LanguageModelChatMessage.User(prompt)], { justification: JUSTIFICATION }, token);
    let out = '';
    for await (const chunk of res.text) out += chunk;
    return out.trim();
  };
  try {
    if (!model) throw new Error('Nenhum modelo de linguagem disponível.');
    return await send(model);
  } catch (e) {
    const alt = await pickModel();
    if (!alt || alt === model) throw e;
    return send(alt);
  }
}

module.exports = { enabled, pickModel, stream, complete, explain };
