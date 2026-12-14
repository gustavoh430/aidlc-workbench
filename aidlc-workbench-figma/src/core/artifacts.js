'use strict';
// Tipos de artefato (2.9): a estrutura do que uma fase produz. Um tipo tem seções ordenadas (título, obrigatória,
// orientação). A fase aponta para um tipo; cada skill declara as seções que produz; depois do pipeline,
// as seções obrigatórias são validadas. Funções puras, sem vscode.
const { ActionError, uid, KEY_RE, s, len, throwIf, bumpPatch, addEvent } = require('./util');

const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const sec = (title, required, guidance) => ({ key: norm(title), title, required: !!required, guidance: guidance || '' });

/** Tipos de exemplo (somente leitura; "Duplicar como local" para adaptar). */
const BUILTIN = [
  { key: 'discovery', name: 'Discovery', description: 'Entendimento do problema e história inicial, a partir da conversa com o PO.', sections: [
    sec('Problema', true, 'Quem sofre, o que acontece hoje, por que importa e o custo de não resolver.'),
    sec('Contexto', true, 'Sistemas, dados, restrições regulatórias, técnicas e de prazo.'),
    sec('Stakeholders', false, 'Grupos impactados e o interesse de cada um.'),
    sec('História de usuário', true, 'Como <persona>, quero <ação>, para <benefício>.'),
    sec('Critérios de aceite', true, 'Dado/Quando/Então: caminho feliz, erros e limites.'),
    sec('Regras de negócio', false, 'RN-1, RN-2… rastreáveis até a conversa.'),
    sec('Fora de escopo', true, 'O que explicitamente não entra.'),
    sec('Riscos e perguntas em aberto', true, 'O que bloqueia as próximas fases.'),
  ] },
  { key: 'historias', name: 'Histórias e critérios', description: 'Histórias de usuário testáveis com critérios de aceite.', sections: [
    sec('Histórias de usuário', true, 'Uma intenção por história, formato Como/quero/para.'),
    sec('Critérios de aceite', true, 'Dado/Quando/Então para cada história.'),
    sec('Regras de negócio', true, 'Numeradas e rastreáveis.'),
    sec('Priorização', false, 'Ordem por valor e risco, com justificativa.'),
    sec('Perguntas em aberto', false, ''),
  ] },
  { key: 'solution-design', name: 'Solution Design', description: 'Desenho da solução, decisões e riscos técnicos.', sections: [
    sec('Visão geral', true, 'Resumo da solução em poucas linhas.'),
    sec('Arquitetura', true, 'Componentes, responsabilidades e fluxo principal (Mermaid).'),
    sec('Integrações', false, 'Origem, destino, protocolo e dados.'),
    sec('Decisões (ADR)', true, 'Contexto, decisão, alternativas e consequências.'),
    sec('Requisitos não funcionais', true, 'Segurança, desempenho, observabilidade, dados pessoais.'),
    sec('Riscos', true, 'Risco, impacto, probabilidade e mitigação.'),
  ] },
  { key: 'plano-de-implementacao', name: 'Plano de implementação', description: 'Tarefas pequenas, ordenadas por dependência.', sections: [
    sec('Tarefas', true, 'Até 1 dia cada, com critério de pronto, dependências e estimativa.'),
    sec('Sequência e paralelismo', true, 'Ondas ou marcos; o que pode ir em paralelo.'),
    sec('Pontos de atenção', false, 'Migrações, feature flags, revisões de segurança.'),
  ] },
  { key: 'plano-de-testes', name: 'Plano de testes', description: 'Casos de teste e avaliação de qualidade.', sections: [
    sec('Casos de teste', true, 'Pré-condição, passos e resultado esperado.'),
    sec('Cobertura dos critérios', true, 'Cada critério de aceite e os casos que o cobrem.'),
    sec('Riscos de qualidade', false, ''),
    sec('Recomendação', true, 'Seguir, seguir com ressalvas ou não seguir, com motivo.'),
  ] },
  { key: 'modelo-de-ameacas', name: 'Modelo de ameaças', description: 'Ameaças por componente e mitigações.', sections: [
    sec('Ativos e fronteiras de confiança', true, ''),
    sec('Ameaças (STRIDE)', true, 'Tabela: componente, ameaça, categoria, impacto, probabilidade.'),
    sec('Checklist OWASP', false, 'Status por item do Top 10.'),
    sec('Mitigações', true, 'Ação, responsável sugerido e prioridade.'),
  ] },
  { key: 'plano-de-entrega', name: 'Plano de entrega', description: 'Deploy, go/no-go e rollback.', sections: [
    sec('Passos de deploy', true, 'Numerados, com responsável e verificação.'),
    sec('Go/no-go', true, 'Critérios objetivos.'),
    sec('Rollback', true, 'Gatilhos, passos, tempo estimado e validação.'),
    sec('Verificações pós-deploy', true, ''),
    sec('Comunicação', false, 'Quem avisar, quando e por onde.'),
  ] },
  { key: 'observabilidade', name: 'Observabilidade', description: 'SLOs, alertas e painéis.', sections: [
    sec('SLIs e SLOs', true, 'Metas numéricas e janela de medição.'),
    sec('Alertas', true, 'Condição, severidade e quem é acionado.'),
    sec('Painéis', false, ''),
    sec('Riscos operacionais', false, ''),
  ] },
].map((t) => Object.assign({ id: `at-${t.key}`, version: '1.0.0', origin: 'builtin', status: 'active', format: 'markdown' }, t));

/** Seções que as skills de exemplo produzem: "tipo/seção". */
const SKILL_SECTIONS = {
  'mapear-problema': ['discovery/problema'],
  'entrevistar-stakeholders': ['discovery/stakeholders'],
  'analisar-contexto': ['discovery/contexto'],
  'escrever-historias': ['historias/historias-de-usuario', 'discovery/historia-de-usuario'],
  'criterios-de-aceite': ['historias/criterios-de-aceite', 'discovery/criterios-de-aceite', 'plano-de-testes/cobertura-dos-criterios'],
  'priorizar-backlog': ['historias/priorizacao'],
  'desenhar-arquitetura': ['solution-design/arquitetura', 'solution-design/integracoes'],
  'registrar-adr': ['solution-design/decisoes-adr'],
  'avaliar-riscos': ['solution-design/riscos'],
  'quebrar-tarefas': ['plano-de-implementacao/tarefas'],
  'plano-de-implementacao': ['plano-de-implementacao/sequencia-e-paralelismo', 'plano-de-implementacao/pontos-de-atencao'],
  'gerar-casos-de-teste': ['plano-de-testes/casos-de-teste'],
  'relatorio-de-qualidade': ['plano-de-testes/riscos-de-qualidade', 'plano-de-testes/recomendacao'],
  'plano-de-deploy': ['plano-de-entrega/passos-de-deploy', 'plano-de-entrega/go-no-go', 'plano-de-entrega/verificacoes-pos-deploy'],
  'plano-de-rollback': ['plano-de-entrega/rollback'],
  'definir-slos': ['observabilidade/slis-e-slos'],
  'relatorio-de-observabilidade': ['observabilidade/alertas', 'observabilidade/paineis'],
  'modelagem-de-ameacas': ['modelo-de-ameacas/ameacas-stride', 'modelo-de-ameacas/mitigacoes', 'modelo-de-ameacas/ativos-e-fronteiras-de-confianca'],
  'checklist-owasp': ['modelo-de-ameacas/checklist-owasp'],
};

/** Fases sem tipo escolhido usam o tipo de exemplo pela chave da fase ("automático"). */
const PHASE_TYPE = {
  discovery: 'discovery', inception: 'historias', 'solution-design': 'solution-design', engineering: 'plano-de-implementacao',
  quality: 'plano-de-testes', 'security-review': 'modelo-de-ameacas', delivery: 'plano-de-entrega', observability: 'observabilidade',
  correcao: 'plano-de-implementacao', validacao: 'plano-de-testes', deploy: 'plano-de-entrega',
};

const clone = (x) => JSON.parse(JSON.stringify(x));

/** Garante a lista de tipos no catálogo; os de exemplo sempre na versão do código. Devolve true se mudou. */
function ensureArtifactTypes(catalog) {
  const before = JSON.stringify(catalog.artifactTypes || null);
  const local = (Array.isArray(catalog.artifactTypes) ? catalog.artifactTypes : []).filter((t) => t && t.origin !== 'builtin');
  catalog.artifactTypes = BUILTIN.map(clone).concat(local);
  return JSON.stringify(catalog.artifactTypes) !== before;
}

/** Tipo efetivo da fase: escolhido ("typeKey"), nenhum ("-") ou automático pela chave da fase. */
function typeForPhase(catalog, def) {
  const k = def && def.artifact ? def.artifact.typeKey : undefined;
  if (k === '-') return null;
  const key = k || PHASE_TYPE[def && def.key];
  const list = (catalog && catalog.artifactTypes) || BUILTIN;
  return (key && list.find((t) => t.key === key)) || null;
}

/** Seções ("tipo/seção") que a skill produz: as dela (local) ou as de exemplo, pela chave. */
function sectionsOf(skill) {
  if (!skill) return [];
  if (Array.isArray(skill.sections) && skill.sections.length) return skill.sections;
  return SKILL_SECTIONS[skill.key] || [];
}

/** Seções do tipo que a skill produz (na ordem do tipo). */
function skillSectionsFor(skill, type) {
  if (!type) return [];
  const mine = new Set(sectionsOf(skill).filter((x) => x.startsWith(`${type.key}/`)).map((x) => x.slice(type.key.length + 1)));
  return type.sections.filter((sc) => mine.has(sc.key));
}

// ------------------------------------------------------------------ Markdown por seções (## Título)

const H2 = /^##(?!#)\s+(.+?)\s*#*\s*$/;

function parse(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const out = { preamble: [], sections: [] };
  let cur = null;
  let fence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const m = !fence && H2.exec(line);
    if (m) { cur = { title: m[1].trim(), key: norm(m[1]), body: [] }; out.sections.push(cur); continue; }
    (cur ? cur.body : out.preamble).push(line);
  }
  return {
    preamble: out.preamble.join('\n').trim(),
    sections: out.sections.map((x) => ({ title: x.title, key: x.key, body: x.body.join('\n').trim() })),
  };
}

function serialize(doc) {
  const parts = [];
  if (doc.preamble) parts.push(doc.preamble);
  for (const x of doc.sections) parts.push(`## ${x.title}\n\n${x.body}`.trim());
  return `${parts.join('\n\n').trim()}\n`;
}

/** A seção do documento corresponde à seção do tipo? (chave igual, ou o título começa com ela: "Riscos técnicos" ≈ "riscos"). */
const matches = (docSec, typeSec) => docSec.key === typeSec.key || docSec.key.startsWith(`${typeSec.key}-`);

/** Troca (ou insere na ordem do tipo) as seções de `partial` no documento `draft`. */
function mergeSections(draft, partial, type) {
  const doc = parse(draft);
  const add = parse(partial).sections;
  const order = (x) => { const i = type ? type.sections.findIndex((t) => matches(x, t)) : -1; return i < 0 ? 999 : i; };
  for (const ns of add) {
    const ts = type && type.sections.find((t) => matches(ns, t));
    const target = doc.sections.find((d) => d.key === ns.key || (ts && matches(d, ts)));
    if (target) { target.body = ns.body; continue; }
    const pos = doc.sections.findIndex((d) => order(d) > order(ns));
    if (pos < 0) doc.sections.push(ns); else doc.sections.splice(pos, 0, ns);
  }
  return serialize(doc);
}

const MIN_BODY = 15;

/** Seções obrigatórias ausentes ou vazias. */
function validate(md, type) {
  if (!type) return { ok: true, missing: [], checked: 0 };
  const doc = parse(md);
  const missing = type.sections.filter((t) => t.required).filter((t) => {
    const d = doc.sections.find((x) => matches(x, t));
    return !d || d.body.replace(/\s+/g, '').length < MIN_BODY;
  }).map((t) => t.title);
  return { ok: missing.length === 0, missing, checked: type.sections.filter((t) => t.required).length };
}

// ------------------------------------------------------------------ catálogo: criar/editar tipo local

function saveArtifactType(state, data, ctx) {
  ensureArtifactTypes(state.catalog);
  const list = state.catalog.artifactTypes;
  const d = data || {};
  const existing = d.id ? list.find((x) => x.id === d.id) : null;
  if (d.id && !existing) throw new ActionError('NOT_FOUND', 'Tipo de artefato não encontrado.');
  if (existing && existing.origin !== 'local') throw new ActionError('VALIDATION', 'Tipos de exemplo são somente leitura. Use "Duplicar como local".');
  const errs = {};
  const key = s(d.key).toLowerCase();
  if (!KEY_RE.test(key) || key.length < 3 || key.length > 48) errs.key = 'Chave em kebab-case, de 3 a 48 caracteres (ex.: contrato-de-api).';
  else if (list.some((x) => x.key === key && x.id !== d.id)) errs.key = 'Já existe um tipo com esta chave.';
  const name = len(errs, 'name', d.name, 2, 60, 'Nome');
  const description = len(errs, 'description', d.description, 0, 2000, 'Descrição');
  const raw = Array.isArray(d.sections) ? d.sections : [];
  const sections = [];
  const seen = new Set();
  raw.forEach((x) => {
    const title = s(x && x.title);
    if (!title) return;
    const k = norm(title);
    if (seen.has(k)) { errs.sections = `Seção repetida: "${title}".`; return; }
    seen.add(k);
    if (title.length > 80) errs.sections = 'Título de seção com no máximo 80 caracteres.';
    const guidance = typeof (x && x.guidance) === 'string' ? x.guidance.trim() : '';
    if (guidance.length > 2000) errs.sections = 'Orientação de seção com no máximo 2.000 caracteres.';
    sections.push({ key: k, title, required: !!(x && x.required), guidance });
  });
  if (!sections.length && !errs.sections) errs.sections = 'Inclua ao menos uma seção.';
  else if (sections.length > 30) errs.sections = 'No máximo 30 seções.';
  throwIf(errs, 'Revise os campos destacados.');
  const item = existing || { id: uid(), origin: 'local', version: '0.1.0', status: 'active', format: 'markdown' };
  Object.assign(item, { key, name, description, sections });
  if (existing) item.version = bumpPatch(item.version);
  else list.push(item);
  addEvent(state, ctx, { type: 'artifactType.saved', text: `Tipo de artefato local ${name} ${existing ? 'atualizado' : 'criado'} (v${item.version}).` });
  return item;
}

module.exports = {
  BUILTIN, SKILL_SECTIONS, PHASE_TYPE, norm, ensureArtifactTypes, typeForPhase, sectionsOf, skillSectionsFor,
  parse, serialize, mergeSections, validate, saveArtifactType,
};
