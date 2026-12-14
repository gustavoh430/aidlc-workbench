'use strict';
// Dados fictícios da PoC (seção 4.2 do planejamento). Nada aqui é real.

const SEED_AT = '2026-12-01T12:00:00.000Z';

const ROLES = [
  ['PO', 'Product Owner'], ['TL', 'Tech Lead'], ['Dev', 'Desenvolvimento'],
  ['QA', 'Qualidade'], ['Delivery', 'Delivery'], ['SRE', 'SRE'],
].map(([key, name]) => ({ id: `role-${key.toLowerCase()}`, key, name, builtin: true }));

const R = (key) => `role-${key.toLowerCase()}`;

function agent(key, name, description, roles, tags, extra) {
  return Object.assign({
    id: `ag-${key}`, key, name, description, version: '1.0.0', origin: 'builtin',
    suggestedRoleKeys: roles, compatibleSkillTags: tags, status: 'active',
  }, extra || {});
}
function skill(key, name, description, tags, inputs, outputs, extra) {
  return Object.assign({
    id: `sk-${key}`, key, name, description, version: '1.0.0', origin: 'builtin',
    tags, inputs: inputs || [], outputs: outputs || [], status: 'active',
  }, extra || {});
}

const MK_PUB = {
  seclab: { name: 'SecLab Fictícia', verified: true },
  a11y: { name: 'Acessa Labs (fictício)', verified: true },
  perf: { name: 'PerfWorks (fictício)', verified: false },
  priv: { name: 'Privacidade & Cia (fictício)', verified: true },
  docs: { name: 'DocSmith (fictício)', verified: false },
  code: { name: 'CodeGuild (fictício)', verified: true },
};

/** Marketplace simulado: lista somente leitura empacotada com a extensão (RN-07). */
const MARKETPLACE = [
  { kind: 'agent', key: 'threat-modeler', name: 'Threat Modeler', version: '1.1.0', publisher: MK_PUB.seclab,
    description: 'Modela ameaças por componente e sugere mitigações.', changelog: '1.1.0: STRIDE por componente e resumo executivo. 1.0.0: versão inicial.',
    tags: ['segurança'], compatibleSkillTags: ['security'], suggestedRoleKeys: ['TL'], recommendedSkillKeys: ['modelagem-de-ameacas', 'checklist-owasp'] },
  { kind: 'agent', key: 'accessibility-reviewer', name: 'Accessibility Reviewer', version: '1.0.0', publisher: MK_PUB.a11y,
    description: 'Revisa critérios WCAG em telas e fluxos.', changelog: '1.0.0: versão inicial.',
    tags: ['qualidade'], compatibleSkillTags: ['a11y', 'quality'], suggestedRoleKeys: ['QA'], recommendedSkillKeys: ['revisar-acessibilidade'] },
  { kind: 'agent', key: 'performance-analyst', name: 'Performance Analyst', version: '0.9.0', publisher: MK_PUB.perf,
    description: 'Planeja testes de carga e analisa gargalos.', changelog: '0.9.0: prévia pública.',
    tags: ['desempenho'], compatibleSkillTags: ['performance'], suggestedRoleKeys: ['SRE', 'QA'], recommendedSkillKeys: ['testes-de-carga'] },
  { kind: 'agent', key: 'privacy-reviewer', name: 'Privacy Reviewer', version: '1.2.0', publisher: MK_PUB.priv,
    description: 'Avalia tratamento de dados pessoais e aderência à LGPD.', changelog: '1.2.0: checklist LGPD atualizado. 1.1.0: mapa de dados.',
    tags: ['privacidade'], compatibleSkillTags: ['privacy', 'compliance'], suggestedRoleKeys: ['TL', 'PO'], recommendedSkillKeys: ['checklist-lgpd', 'mapear-dados-pessoais'] },
  { kind: 'agent', key: 'tech-writer', name: 'Tech Writer', version: '1.0.0', publisher: MK_PUB.docs,
    description: 'Escreve documentação técnica e de API.', changelog: '1.0.0: versão inicial.',
    tags: ['documentação'], compatibleSkillTags: ['docs'], suggestedRoleKeys: ['Dev'], recommendedSkillKeys: ['documentar-api', 'gerar-changelog'] },
  { kind: 'agent', key: 'code-reviewer', name: 'Code Reviewer', version: '2.0.0', publisher: MK_PUB.code,
    description: 'Revisa código e dependências com foco em manutenção.', changelog: '2.0.0: análise de dependências. 1.0.0: versão inicial.',
    tags: ['engenharia'], compatibleSkillTags: ['code-review', 'engineering'], suggestedRoleKeys: ['Dev', 'TL'], recommendedSkillKeys: ['revisar-codigo', 'analisar-dependencias'] },
  { kind: 'skill', key: 'modelagem-de-ameacas', name: 'Modelagem de ameaças', version: '1.0.0', publisher: MK_PUB.seclab,
    description: 'Identifica ameaças com STRIDE.', changelog: '1.0.0: versão inicial.', tags: ['security'] },
  { kind: 'skill', key: 'checklist-owasp', name: 'Checklist OWASP', version: '1.0.0', publisher: MK_PUB.seclab,
    description: 'Verifica o OWASP Top 10 de forma guiada.', changelog: '1.0.0: versão inicial.', tags: ['security'] },
  { kind: 'skill', key: 'revisar-acessibilidade', name: 'Revisar acessibilidade', version: '1.0.0', publisher: MK_PUB.a11y,
    description: 'Checklist WCAG 2.2 AA.', changelog: '1.0.0: versão inicial.', tags: ['a11y', 'quality'] },
  { kind: 'skill', key: 'testes-de-carga', name: 'Testes de carga', version: '0.9.0', publisher: MK_PUB.perf,
    description: 'Roteiro de testes de carga.', changelog: '0.9.0: prévia.', tags: ['performance'] },
  { kind: 'skill', key: 'mapear-dados-pessoais', name: 'Mapear dados pessoais', version: '1.1.0', publisher: MK_PUB.priv,
    description: 'Inventário de dados pessoais por fluxo.', changelog: '1.1.0: categorias sensíveis.', tags: ['privacy'] },
  { kind: 'skill', key: 'documentar-api', name: 'Documentar API', version: '1.0.0', publisher: MK_PUB.docs,
    description: 'Gera referência de API a partir do desenho.', changelog: '1.0.0: versão inicial.', tags: ['docs'] },
  { kind: 'skill', key: 'revisar-codigo', name: 'Revisar código', version: '2.0.0', publisher: MK_PUB.code,
    description: 'Roteiro de revisão de código.', changelog: '2.0.0: novos critérios.', tags: ['code-review'] },
  { kind: 'skill', key: 'checklist-lgpd', name: 'Checklist LGPD', version: '1.2.0', publisher: MK_PUB.priv,
    description: 'Verificação de bases legais e retenção.', changelog: '1.2.0: retenção e descarte.', tags: ['privacy', 'compliance'] },
  { kind: 'skill', key: 'analisar-dependencias', name: 'Analisar dependências', version: '1.0.0', publisher: MK_PUB.code,
    description: 'Lista dependências e riscos conhecidos (fictício).', changelog: '1.0.0: versão inicial.', tags: ['security', 'code-review'] },
  { kind: 'skill', key: 'gerar-changelog', name: 'Gerar changelog', version: '1.0.0', publisher: MK_PUB.docs,
    description: 'Resume mudanças para o changelog.', changelog: '1.0.0: versão inicial.', tags: ['docs', 'delivery'] },
].map((l) => Object.assign({ id: `mk-${l.key}`, simulated: true }, l));

function installedFrom(listingKey, version) {
  const l = MARKETPLACE.find((x) => x.key === listingKey);
  return {
    origin: 'marketplace', version,
    source: { listingId: l.id, publisher: l.publisher.name, installedAt: SEED_AT },
  };
}

function buildCatalog() {
  const agents = [
    agent('discovery-analyst', 'Discovery Analyst', 'Mapeia o problema, o contexto e os stakeholders.', ['PO'], ['discovery']),
    agent('requirements-writer', 'Requirements Writer', 'Escreve histórias e critérios de aceite.', ['PO'], ['requirements']),
    agent('solution-architect', 'Solution Architect', 'Desenha a solução e registra decisões de arquitetura.', ['TL'], ['architecture']),
    agent('implementation-planner', 'Implementation Planner', 'Quebra a solução em tarefas e plano de implementação.', ['Dev', 'TL'], ['engineering']),
    agent('qa-engineer', 'QA Engineer', 'Planeja testes e consolida a qualidade.', ['QA'], ['quality']),
    agent('release-coordinator', 'Release Coordinator', 'Planeja deploy e rollback.', ['Delivery'], ['delivery']),
    agent('sre-observer', 'SRE Observer', 'Define SLOs e acompanha a observabilidade.', ['SRE'], ['observability']),
    agent('threat-modeler', 'Threat Modeler', 'Modela ameaças por componente e sugere mitigações.', ['TL'], ['security'],
      installedFrom('threat-modeler', '1.0.0')),
  ];
  const skills = [
    skill('mapear-problema', 'Mapear problema', 'Descreve o problema e quem é afetado.', ['discovery'], ['briefing'], ['mapa do problema']),
    skill('entrevistar-stakeholders', 'Entrevistar stakeholders', 'Roteiro e síntese de entrevistas.', ['discovery'], ['lista de stakeholders'], ['síntese']),
    skill('analisar-contexto', 'Analisar contexto', 'Levanta restrições, sistemas e dados envolvidos.', ['discovery', 'architecture'], [], ['contexto']),
    skill('escrever-historias', 'Escrever histórias', 'Histórias de usuário no formato padrão.', ['requirements'], ['mapa do problema'], ['histórias']),
    skill('criterios-de-aceite', 'Critérios de aceite', 'Critérios em Dado/Quando/Então.', ['requirements', 'quality'], ['histórias'], ['critérios']),
    skill('priorizar-backlog', 'Priorizar backlog', 'Ordena histórias por valor e risco.', ['requirements'], ['histórias'], ['backlog']),
    skill('desenhar-arquitetura', 'Desenhar arquitetura', 'Componentes, integrações e fluxos.', ['architecture'], ['histórias'], ['desenho']),
    skill('registrar-adr', 'Registrar ADR', 'Registra decisões de arquitetura.', ['architecture'], ['desenho'], ['ADR']),
    skill('avaliar-riscos', 'Avaliar riscos', 'Lista riscos técnicos e mitigações.', ['architecture', 'security'], ['desenho'], ['riscos']),
    skill('quebrar-tarefas', 'Quebrar tarefas', 'Divide o trabalho em tarefas pequenas.', ['engineering'], ['desenho'], ['tarefas']),
    skill('plano-de-implementacao', 'Plano de implementação', 'Sequência, dependências e pontos de atenção.', ['engineering'], ['tarefas'], ['plano']),
    skill('gerar-casos-de-teste', 'Gerar casos de teste', 'Casos de teste a partir dos critérios.', ['quality'], ['critérios'], ['casos de teste']),
    skill('relatorio-de-qualidade', 'Relatório de qualidade', 'Consolida resultados e riscos de qualidade.', ['quality'], ['casos de teste'], ['relatório']),
    skill('plano-de-deploy', 'Plano de deploy', 'Passos, janelas e responsáveis.', ['delivery'], ['plano'], ['plano de deploy']),
    skill('plano-de-rollback', 'Plano de rollback', 'Como voltar atrás com segurança.', ['delivery'], ['plano de deploy'], ['rollback']),
    skill('definir-slos', 'Definir SLOs', 'Indicadores e metas de serviço.', ['observability'], [], ['SLOs']),
    skill('relatorio-de-observabilidade', 'Relatório de observabilidade', 'Painéis e alertas sugeridos.', ['observability'], ['SLOs'], ['relatório']),
    skill('modelagem-de-ameacas', 'Modelagem de ameaças', 'Identifica ameaças com STRIDE.', ['security'], ['desenho'], ['ameaças'],
      installedFrom('modelagem-de-ameacas', '1.0.0')),
    skill('checklist-owasp', 'Checklist OWASP', 'Verifica o OWASP Top 10 de forma guiada.', ['security'], [], ['checklist'],
      installedFrom('checklist-owasp', '1.0.0')),
  ];
  return { agents, skills };
}

/** Roteiro padrão da conversa de discovery com o PO (configurável por fase no editor). */
const DISCOVERY_QUESTIONS = [
  'Qual problema queremos resolver e para quem?',
  'Como isso acontece hoje? Quais são as dores do processo atual?',
  'Qual resultado esperamos e como saberemos que deu certo (métricas)?',
  'Quais regras de negócio, restrições regulatórias ou prazos existem?',
  'O que está fora do escopo desta demanda?',
  'Quem são os usuários e stakeholders impactados?',
  'Há dependências, riscos ou dúvidas já conhecidos?',
];

const TEMPLATE = [
  '# {{phase}} · {{demandKey}}',
  '',
  '> Artefato de exemplo gerado pela simulação local da PoC. Nenhum agente foi executado e nenhum dado saiu da máquina.',
  '',
  '- **Demanda:** {{demandKey}} · {{demandTitle}}',
  '- **Workflow:** {{workflow}} v{{version}}',
  '- **Agente:** {{agent}}',
  '- **Skills (prioridade sugerida):** {{skills}}',
  '- **Gerado em:** {{date}}',
  '',
  '## Resumo',
  '',
  '{{guidance}}',
  '',
  '## Conteúdo de exemplo',
  '',
  '1. Ponto principal levantado nesta fase.',
  '2. Decisão ou recomendação, com justificativa.',
  '3. Riscos e dúvidas em aberto.',
  '',
  '## Próximos passos',
  '',
  '- [ ] Revisar com o aprovador ({{approver}}).',
  '- [ ] Repassar para a próxima fase.',
  '',
].join('\n');

function phase(id, key, name, exec, appr, agentKey, skillKeys, inputs, fileName, opts) {
  const o = opts || {};
  return {
    id, key, name,
    executorRoleId: R(exec), approverRoleId: R(appr),
    agent: { id: `ag-${agentKey}`, version: '1.0.0' },
    skills: skillKeys.map((k) => ({ id: `sk-${k}`, version: '1.0.0' })),
    inputs: inputs.map((i) => (typeof i === 'string' ? { phaseId: i, required: true } : i)),
    artifact: { fileName, title: name, template: TEMPLATE },
    approval: { required: true, minApprovals: 1 },
    optional: !!o.optional,
    guidance: o.guidance || `Produza o artefato de ${name} com base nas entradas aprovadas.`,
    conversation: o.conversation ? { enabled: true, questions: DISCOVERY_QUESTIONS.slice() } : { enabled: false, questions: [] },
  };
}

function padraoStages(withSecurity) {
  const P = {
    discovery: phase('ph-discovery', 'discovery', 'Discovery', 'PO', 'TL', 'discovery-analyst',
      ['mapear-problema', 'entrevistar-stakeholders', 'analisar-contexto'], [], '01-discovery.md',
      { guidance: 'Converse com o PO para entender o problema e escreva a história de usuário com critérios de aceite.', conversation: true }),
    inception: phase('ph-inception', 'inception', 'Inception', 'PO', 'TL', 'requirements-writer',
      ['escrever-historias', 'criterios-de-aceite', 'priorizar-backlog'], ['ph-discovery'], '02-inception.md',
      { guidance: 'Transforme o problema em histórias com critérios de aceite.' }),
    solution: phase('ph-solution', 'solution-design', 'Solution Design', 'TL', 'PO', 'solution-architect',
      ['desenhar-arquitetura', 'registrar-adr', 'avaliar-riscos'], ['ph-inception'], '03-solution-design.md',
      { guidance: 'Desenhe a solução, registre decisões e riscos.' }),
    engineering: phase('ph-engineering', 'engineering', 'Engineering', 'Dev', 'TL', 'implementation-planner',
      ['quebrar-tarefas', 'plano-de-implementacao'], ['ph-solution'], '04-engineering.md'),
    quality: phase('ph-quality', 'quality', 'Quality', 'QA', 'TL', 'qa-engineer',
      ['gerar-casos-de-teste', 'relatorio-de-qualidade', 'criterios-de-aceite'], ['ph-engineering'], '05-quality.md'),
    security: phase('ph-security', 'security-review', 'Security Review', 'TL', 'PO', 'threat-modeler',
      ['modelagem-de-ameacas', 'checklist-owasp'], ['ph-engineering'], '05b-security-review.md',
      { optional: true, guidance: 'Avalie ameaças e controles. Fase opcional: pode ser pulada com justificativa.' }),
    delivery: phase('ph-delivery', 'delivery', 'Delivery', 'Delivery', 'TL', 'release-coordinator',
      ['plano-de-deploy', 'plano-de-rollback'],
      withSecurity ? ['ph-quality', { phaseId: 'ph-security', required: false }] : ['ph-quality'], '06-delivery.md'),
    observability: phase('ph-observability', 'observability', 'Observability', 'SRE', 'TL', 'sre-observer',
      ['definir-slos', 'relatorio-de-observabilidade'], ['ph-delivery'], '07-observability.md'),
  };
  return [
    { id: 'st-discovery', name: 'Discovery', phases: [P.discovery] },
    { id: 'st-inception', name: 'Inception', phases: [P.inception] },
    { id: 'st-solution', name: 'Solution Design', phases: [P.solution] },
    { id: 'st-engineering', name: 'Engineering', phases: [P.engineering] },
    { id: 'st-quality', name: withSecurity ? 'Validação' : 'Quality', phases: withSecurity ? [P.quality, P.security] : [P.quality] },
    { id: 'st-delivery', name: 'Delivery', phases: [P.delivery] },
    { id: 'st-observability', name: 'Observability', phases: [P.observability] },
  ];
}

function hotfixStages() {
  return [
    { id: 'st-hf-triage', name: 'Triagem', phases: [phase('ph-hf-triage', 'triagem', 'Triagem', 'TL', 'PO', 'solution-architect', ['avaliar-riscos'], [], '01-triagem.md')] },
    { id: 'st-hf-fix', name: 'Correção', phases: [phase('ph-hf-fix', 'correcao', 'Correção', 'Dev', 'TL', 'implementation-planner', ['quebrar-tarefas'], ['ph-hf-triage'], '02-correcao.md')] },
    { id: 'st-hf-validation', name: 'Validação', phases: [phase('ph-hf-validation', 'validacao', 'Validação', 'QA', 'TL', 'qa-engineer', ['gerar-casos-de-teste'], ['ph-hf-fix'], '03-validacao.md')] },
    { id: 'st-hf-deploy', name: 'Deploy', phases: [phase('ph-hf-deploy', 'deploy', 'Deploy', 'Delivery', 'TL', 'release-coordinator', ['plano-de-deploy', 'plano-de-rollback'], ['ph-hf-validation'], '04-deploy.md')] },
  ];
}

const SEED_PUBLISHER = { memberId: 'seed', name: 'Fixture da PoC' };

function buildWorkflows() {
  return [
    {
      id: 'wf-padrao', key: 'ai-dlc-padrao', name: 'AI-DLC Padrão',
      description: 'Processo completo do AI-DLC, da descoberta à observabilidade.',
      versions: [
        { number: 1, publishedAt: '2026-11-01T12:00:00.000Z', changelog: 'Versão inicial: 7 fases lineares.', publishedBy: SEED_PUBLISHER, stages: padraoStages(false) },
        { number: 2, publishedAt: '2026-12-01T12:00:00.000Z', changelog: 'Estágio Validação com Quality e Security Review (opcional) em paralelo.', publishedBy: SEED_PUBLISHER, stages: padraoStages(true) },
      ],
      draft: null, archived: false,
    },
    {
      id: 'wf-hotfix', key: 'hotfix', name: 'Hotfix',
      description: 'Processo curto e linear para correções urgentes.',
      versions: [
        { number: 1, publishedAt: '2026-11-15T12:00:00.000Z', changelog: 'Versão inicial.', publishedBy: SEED_PUBLISHER, stages: hotfixStages() },
      ],
      draft: null, archived: false,
    },
  ];
}

function seedArtifact(demand, phaseDef, workflowVersion, agentName, skillNames, state, n) {
  return {
    id: `art-${demand}-${phaseDef.key}-${n}`, version: n, fileName: phaseDef.artifact.fileName,
    content: `# ${phaseDef.name} · ${demand}\n\n> Artefato de exemplo da fixture (simulado).\n`,
    createdAt: SEED_AT, state,
    provenance: { workflowVersion, phaseKey: phaseDef.key, agent: agentName, skills: skillNames, simulated: true },
    ...(state === 'approved' ? { decision: { by: 'Fixture da PoC', at: SEED_AT, note: '' } } : {}),
  };
}

function buildDemands(catalog, workflows) {
  const name = (id) => (catalog.agents.find((a) => a.id === id) || catalog.skills.find((x) => x.id === id) || { name: id }).name;
  const mk = (key, title, wfId, version, statusByPhase, currentStageId) => {
    const v = workflows.find((w) => w.id === wfId).versions.find((x) => x.number === version);
    const phases = [];
    v.stages.forEach((st) => st.phases.forEach((p) => {
      const status = statusByPhase[p.id] || 'locked';
      const inst = { phaseId: p.id, status, artifacts: [] };
      if (status === 'approved' || status === 'review') {
        inst.artifacts.push(seedArtifact(key, p, version, name(p.agent.id), p.skills.map((sk) => name(sk.id)),
          null, 1));
        inst.artifacts[0].state = status === 'approved' ? 'approved' : 'draft';
        if (status === 'approved') inst.artifacts[0].decision = { by: 'Fixture da PoC', at: SEED_AT, note: '' };
        inst.run = {
          startedAt: SEED_AT, finishedAt: '2026-12-01T12:00:09.000Z', progress: 100,
          steps: [{ kind: 'agent', refId: p.agent.id, name: name(p.agent.id), version: p.agent.version, status: 'done', progress: 100 }]
            .concat(p.skills.map((sk) => ({ kind: 'skill', refId: sk.id, name: name(sk.id), version: sk.version, status: 'done', progress: 100 }))),
        };
      }
      phases.push(inst);
    }));
    return {
      id: `dm-${key.toLowerCase()}`, key, title, createdAt: SEED_AT,
      workflow: { id: wfId, version }, phases, currentStageId, status: 'active',
    };
  };
  return [
    mk('PIX-200', 'Limite noturno configurável', 'wf-padrao', 2, {
      'ph-discovery': 'approved', 'ph-inception': 'approved', 'ph-solution': 'approved', 'ph-engineering': 'approved',
      'ph-quality': 'review', 'ph-security': 'ready',
    }, 'st-quality'),
    mk('PIX-123', 'Pix por aproximação no app', 'wf-padrao', 1, {
      'ph-discovery': 'approved', 'ph-inception': 'approved', 'ph-solution': 'ready',
    }, 'st-solution'),
  ];
}

function emptyWorkspace() {
  return {
    name: '', repo: '', harness: '', okf: '', branch: 'main', channel: '', teamsSimulation: true,
    defaultWorkflowId: null, roles: ROLES.map((r) => ({ ...r })), members: [],
    currentMemberId: null, setupStep: 1, setupCompletedAt: null,
  };
}

/** Squad fictícia "Squad Pix" para o botão "Preencher com squad de exemplo" (RN-67). */
function exampleSquad() {
  const m = (id, name, role, git) => ({ id, name, roleId: R(role), git, email: `${git}@exemplo.test` });
  return {
    name: 'Squad Pix', repo: 'banco-ficticio/pix-artefatos', harness: 'banco-ficticio/harness-catalogo',
    okf: 'banco-ficticio/okf-pix', branch: 'main', channel: 'Squad Pix · Entregas', teamsSimulation: true,
    defaultWorkflowId: 'wf-padrao',
    members: [
      m('mb-ana', 'Ana Lima', 'PO', 'ana-lima'),
      m('mb-bruno', 'Bruno Demo', 'TL', 'bruno-demo'),
      m('mb-carla', 'Carla Souza', 'Dev', 'carla-souza'),
      m('mb-diego', 'Diego Reis', 'QA', 'diego-reis'),
      m('mb-elisa', 'Elisa Prado', 'Delivery', 'elisa-prado'),
      m('mb-fabio', 'Fábio Nunes', 'SRE', 'fabio-nunes'),
    ],
    currentMemberId: 'mb-bruno',
  };
}

function buildFixture() {
  const catalog = buildCatalog();
  require('./artifacts').ensureArtifactTypes(catalog);
  const workflows = buildWorkflows();
  return {
    schemaVersion: 2,
    workspace: emptyWorkspace(),
    catalog,
    workflows,
    demands: buildDemands(catalog, workflows),
    events: [],
    locks: [],
  };
}

module.exports = { buildFixture, exampleSquad, emptyWorkspace, MARKETPLACE, TEMPLATE, ROLES, DISCOVERY_QUESTIONS };
