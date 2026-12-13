// AI-DLC Workbench — plugin local (desenvolvimento) para o Figma desktop. Planejamento 2.6 / PoC 0.4.0.
// No arquivo de Telas (Figma Design):
//   - telas 22 e 29, página única "01 Telas (01–29)", numeração em sequência e quatro faixas (v0.3);
//   - 2.6: componentes de permissão por papel na página 00, faixa "PERMISSÃO POR PAPEL" com os estados
//     das telas 07, 09–12, 14 e 19, e o texto novo do LocalBanner.
// No arquivo de Fluxos (FigJam): fluxos da seção 7.6 (com o clone gerenciado da 2.7), fluxo 7.7 (quem pode agir) e máquina de estados 7.2 com donos.
// Rodar de novo substitui o que o próprio plugin criou antes (marcado com pluginData).

const TAG = 'aidlc-v03';
const TAG26 = 'aidlc-v26';
const NEW_BANNER = 'Teams simulado · avisos aparecem no canal de saída do VS Code';

// ---------------------------------------------------------------- fluxos (Mermaid, mesmo texto do planejamento)
const FLOWS = [
  {
    title: 'v0.3 · Conectar e validar o repositório (RN-81, RN-83..85)',
    src: `flowchart LR
  A["Ação compartilhada ou fim do onboarding"] --> B{"Repositório conectado?"}
  B -- "sim" --> Z["Executa a ação"]
  B -- "não" --> C["REPO_REQUIRED: abre diálogo de conexão"]
  C --> D{"Pasta aberta?"}
  D -- "não" --> D1["Abrir pasta ou clonar o repo da squad"]
  D -- "sim" --> E{"É repositório git?"}
  E -- "não" --> E1["Inicializar (teste local)"]
  E -- "sim" --> F{"Remoto igual ao da squad?"}
  F -- "não" --> F1["Erro: clonar o da squad ou adotar o aberto"]
  F1 -- "adotar" --> G
  F -- "sim" --> G{"Remoto acessível e branch ok?"}
  G -- "não" --> G1["Aviso de acesso: credenciais são do git do usuário"]
  G -- "sim" --> H{"Estrutura .aidlc/ existe?"}
  H -- "não" --> H1["Criar estrutura + levar demandas locais, commit e push"]
  H -- "sim" --> H2["Reutilizar: estado do repo prevalece"]
  H1 --> I["Conectado: repete a ação pendente"]
  H2 --> I
  I --> Z`,
  },
  {
    title: 'v0.3 · Ação compartilhada e sincronização de 60 s (RN-78, RN-82)',
    src: `flowchart LR
  A["Ação do usuário"] --> B["pull --rebase"]
  B --> C{"Chegou mudança da equipe?"}
  C -- "sim" --> C1["STALE_STATE: tela atualiza, usuário repete"]
  C -- "não" --> D["Aplica a ação no estado"]
  D --> E["Grava .aidlc/ e faz commit"]
  E --> F{"push aceito?"}
  F -- "sim" --> G["Pronto: equipe vê no próximo sync"]
  F -- "conflito" --> H["Desfaz o commit, recarrega do repo: CONFLICT"]
  F -- "sem acesso" --> I["Push pendente: tenta no próximo sync"]
  S["A cada 60 s: fetch + pull"] --> T{"Mudou algo?"}
  T -- "sim" --> U["Mescla com execuções locais e avisa: Atualização da equipe"]`,
  },
  {
    title: 'v0.3 · Editar artefato com trava (RN-75..77)',
    src: `flowchart LR
  A["Editar (sidebar, editor ou @aidlc /editar)"] --> B{"Trava de outra pessoa válida?"}
  B -- "sim" --> B1["Bloqueado: só leitura, decisões ocultas"]
  B -- "não" --> C["Pega a trava 2h: locks/ID/fase.json, push"]
  C --> D["Edita o arquivo em artefatos/"]
  D --> E{"Salvou manualmente?"}
  E -- "autosave" --> D
  E -- "sim" --> F{"Base ainda é a última versão?"}
  F -- "sim" --> G["Cria vN+1 em revisão, libera a trava"]
  F -- "não" --> H["Conflito: abre diff repo x edição"]
  C --> L["Liberar ou expirar"]`,
  },
  {
    title: 'v0.3 · Devolver fase (RN-70..72)',
    src: `flowchart LR
  A["Fase aprovada ou pulada"] --> B["Devolver + motivo"]
  B --> C["Fase volta a pronta; estágio dela vira o atual"]
  C --> D["Fases de estágios posteriores: bloqueadas, execuções canceladas"]
  D --> E["Artefatos posteriores: substituídos; o da fase: devolvido"]
  E --> F{"Fase conversacional?"}
  F -- "sim" --> G["Conversa reaberta para complemento"]
  F -- "não" --> H["Pronta para refazer"]
  G --> H
  H --> I["Commit, push e aviso no Teams (simulado)"]`,
  },
  {
    title: 'v0.3 · Discovery conversacional (RN-73, RN-74)',
    src: `flowchart LR
  A["Fase Discovery pronta"] --> B{"Canal"}
  B -- "chat" --> C["@aidlc /discovery ID"]
  B -- "sidebar" --> D["Questionário"]
  C --> E["Modelo escolhe a próxima pergunta do roteiro"]
  E --> F["PO responde: grava em conversas/discovery.md"]
  F --> G{"Roteiro coberto ou PO pede concluir?"}
  G -- "não" --> E
  D --> G
  G -- "sim" --> H{"Mínimo de respostas?"}
  H -- "não" --> E
  H -- "sim" --> I["Conversa concluída"]
  I --> J["Gerar história: Copilot ou simulado, com a transcrição"]
  J --> K["Artefato em revisão"]`,
  },
  {
    title: '2.7 · Conectar com clone gerenciado (RN-92..95)',
    src: `flowchart LR
  A["Ação compartilhada, fim do onboarding ou abrir o VS Code"] --> B{"Clone da extensão existe?"}
  B -- "não" --> C["Clonar o repo da squad (git direto; se faltar credencial, login pelo VS Code)"]
  C --> D{"Clonou?"}
  D -- "não" --> D1["Aviso: credenciais do Git desta máquina; tentar de novo"]
  D -- "sim" --> E
  B -- "sim" --> E{"Clone saudável?"}
  E -- "não" --> E1["Guarda edições e commits não publicados como documentos não salvos; volta ao remoto"]
  E1 --> F
  E -- "sim" --> F{"Remoto acessível, identidade e branch ok?"}
  F -- "não" --> F1["Checklist com o motivo; Clonar de novo"]
  F -- "sim" --> G{"Estrutura .aidlc/ existe?"}
  G -- "não" --> G1["Criar estrutura + levar demandas locais, commit e push"]
  G -- "sim" --> G2["Reutilizar: estado do repo prevalece"]
  G1 --> H["Conectado, com qualquer pasta aberta no VS Code"]
  G2 --> H
  H --> I["Opcional: adicionar artefatos ao workspace (Copilot Agent, busca)"]`,
  },
  {
    title: '2.6 · Quem pode agir na fase (RN-86..91)',
    src: `flowchart LR
  A["Ação na fase (sidebar, chat @aidlc ou editor)"] --> B{"Membro atual tem o papel exigido?"}
  B -- "executar, editar, conversar" --> C{"É o papel executor?"}
  B -- "aprovar, rejeitar, devolver" --> D{"É o papel aprovador?"}
  B -- "pular" --> E{"Executor ou aprovador?"}
  C -- "não" --> N{"Alguém da squad tem o papel?"}
  D -- "não" --> N
  E -- "não" --> N
  N -- "sim" --> X["FORBIDDEN: botão desabilitado com o motivo; Vez do PAPEL · nomes"]
  N -- "não" --> OK["Permitido, com aviso: ninguém com o papel"]
  C -- "sim" --> OK
  D -- "sim" --> OK
  E -- "sim" --> OK
  OK --> T{"Trava de outra pessoa válida? (RN-76)"}
  T -- "sim" --> Y["CONFLICT: espera publicar, liberar ou expirar"]
  T -- "não" --> R["Regras da transição (RN-42..48, RN-70..77)"]`,
  },
  {
    title: '2.6 · Máquina de estados da fase, com o dono de cada transição',
    src: `flowchart LR
  S0(("início")) --> L["locked"]
  L -- "estágio anterior completo" --> R["ready"]
  R -- "fase conversacional sem conversa concluída" --> CV["conversa"]
  CV -- "executor: conversa concluída (mín. de respostas)" --> R
  R -- "executor: run (entradas aprovadas)" --> RU["running"]
  RU -- "executor: cancelar; ou interrupção" --> R
  RU -- "progresso 100%, artefato gerado" --> RV["review"]
  RV -- "aprovador: reject (nota)" --> R
  RV -- "executor: editar com trava e salvar (vN+1)" --> RV
  RV -- "aprovador: approve" --> AP["approved"]
  R -- "executor ou aprovador: skip (só opcional)" --> SK["skipped"]
  AP -- "aprovador: devolver (motivo)" --> R
  SK -- "aprovador: devolver (motivo)" --> R
  AP -- "estágio anterior devolvido" --> L
  AP --> FIM(("fim"))
  SK --> FIM`,
  },
];

// ---------------------------------------------------------------- parser e layout (funções puras, testáveis no Node)
const NODE_RE = /^(\w+)(\["[^"]*"\]|\{"[^"]*"\}|\(\("[^"]*"\)\))?/;
function parseNodeRef(s, nodes, order) {
  const m = s.trim().match(NODE_RE);
  if (!m) throw new Error('Nó inválido: ' + s);
  const id = m[1];
  if (!nodes[id]) { nodes[id] = { id, label: id, kind: 'box' }; order.push(id); }
  if (m[2]) {
    const raw = m[2];
    const kind = raw[0] === '{' ? 'decision' : raw[0] === '(' ? 'terminal' : 'box';
    nodes[id].label = raw.replace(/^[\[{(]+"/, '').replace(/"[\]})]+$/, '');
    nodes[id].kind = kind;
  }
  return id;
}
function parseMermaid(src) {
  const nodes = {}; const order = []; const edges = [];
  const lines = src.split('\n').map((l) => l.trim()).filter((l) => l && !/^flowchart|^graph/.test(l));
  for (const line of lines) {
    const m = line.match(/^(.+?)\s*(?:--\s*"([^"]*)"\s*)?-->\s*(.+)$/);
    if (m) {
      const a = parseNodeRef(m[1], nodes, order);
      const b = parseNodeRef(m[3], nodes, order);
      edges.push({ from: a, to: b, label: m[2] || '' });
    } else parseNodeRef(line, nodes, order);
  }
  return { nodes, order, edges };
}
// Camadas da esquerda para a direita: nível = maior caminho a partir das raízes, ignorando arestas de retorno.
function layout(g) {
  const out = {}; for (const id of g.order) out[id] = [];
  for (const e of g.edges) out[e.from].push(e.to);
  const state = {}; const back = new Set();
  const visit = (id) => {
    state[id] = 1;
    for (const t of out[id]) {
      if (state[t] === 1) back.add(id + '>' + t);
      else if (!state[t]) visit(t);
    }
    state[id] = 2;
  };
  const indeg = {}; for (const id of g.order) indeg[id] = 0;
  for (const e of g.edges) indeg[e.to]++;
  for (const id of g.order) if (!state[id] && indeg[id] === 0) visit(id);
  for (const id of g.order) if (!state[id]) visit(id);
  const level = {}; for (const id of g.order) level[id] = 0;
  const fwd = g.edges.filter((e) => !back.has(e.from + '>' + e.to) && e.from !== e.to);
  for (let i = 0; i < g.order.length; i++) for (const e of fwd) level[e.to] = Math.max(level[e.to], level[e.from] + 1);
  const cols = {}; const pos = {};
  for (const id of g.order) { const l = level[id]; cols[l] = cols[l] || []; pos[id] = { col: l, row: cols[l].length }; cols[l].push(id); }
  return { pos, back };
}

if (typeof module !== 'undefined') module.exports = { FLOWS, parseMermaid, layout, get renumberAndLayout() { return renumberAndLayout; }, get buildScreens() { return buildScreens; }, get buildPermissions() { return buildPermissions; }, get updateBannerText() { return updateBannerText; }, get buildFigJam() { return buildFigJam; } };

// ---------------------------------------------------------------- FigJam
async function removeTagged(parent, tag = TAG) {
  for (const n of [...parent.children]) if (n.getPluginData && n.getPluginData('tag') === tag) n.remove();
}
const COLORS = {
  box: { r: 0.87, g: 0.93, b: 1 },
  decision: { r: 1, g: 0.95, b: 0.78 },
  terminal: { r: 0.85, g: 0.96, b: 0.87 },
  section: { r: 0.97, g: 0.97, b: 0.98 },
};
async function buildFigJam() {
  const page = figma.currentPage;
  await page.loadAsync();
  await removeTagged(page);
  await figma.loadFontAsync({ family: 'Inter', style: 'Medium' });
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  let startX = 0;
  for (const n of page.children) startX = Math.max(startX, n.x + n.width);
  startX += 400;
  let y = 0; const made = [];
  const W = 240, H = 110, GX = 120, GY = 70, PAD = 80;
  for (const flow of FLOWS) {
    const g = parseMermaid(flow.src); const { pos } = layout(g);
    const section = figma.createSection();
    section.name = flow.title; section.setPluginData('tag', TAG);
    section.fills = [{ type: 'SOLID', color: COLORS.section }];
    page.appendChild(section);
    const shapes = {}; let maxC = 0, maxR = 0;
    for (const id of g.order) {
      const n = g.nodes[id]; const p = pos[id];
      maxC = Math.max(maxC, p.col); maxR = Math.max(maxR, p.row);
      const s = figma.createShapeWithText();
      s.shapeType = n.kind === 'decision' ? 'DIAMOND' : n.kind === 'terminal' ? 'ELLIPSE' : 'ROUNDED_RECTANGLE';
      const w = n.kind === 'terminal' ? 120 : W; const h = n.kind === 'terminal' ? 80 : (n.kind === 'decision' ? H + 30 : H);
      s.resize(w, h);
      s.fills = [{ type: 'SOLID', color: COLORS[n.kind] }];
      s.text.fontName = { family: 'Inter', style: 'Medium' };
      s.text.characters = n.label; s.text.fontSize = 14;
      section.appendChild(s);
      s.x = PAD + p.col * (W + GX) + (W - w) / 2;
      s.y = PAD + 40 + p.row * (H + 30 + GY) + (H + 30 - h) / 2;
      shapes[id] = s;
    }
    for (const e of g.edges) {
      const c = figma.createConnector();
      c.connectorStart = { endpointNodeId: shapes[e.from].id, magnet: 'AUTO' };
      c.connectorEnd = { endpointNodeId: shapes[e.to].id, magnet: 'AUTO' };
      c.connectorLineType = 'ELBOWED';
      c.connectorEndStrokeCap = 'ARROW_LINES';
      if (e.label) { c.text.fontName = { family: 'Inter', style: 'Regular' }; c.text.characters = e.label; c.text.fontSize = 12; }
      try { section.appendChild(c); } catch (err) { page.appendChild(c); }
    }
    const sw = PAD * 2 + (maxC + 1) * (W + GX) - GX;
    const sh = PAD * 2 + 40 + (maxR + 1) * (H + 30 + GY) - GY;
    section.resizeWithoutConstraints(sw, sh);
    section.x = startX; section.y = y;
    y += sh + 160; made.push(section);
  }
  figma.viewport.scrollAndZoomIntoView(made);
  return made.length + ' fluxos criados no FigJam.';
}

// ---------------------------------------------------------------- Figma Design: telas 08b e 12b
// Helpers de desenho ligados às variáveis e componentes do arquivo de Telas.
async function makeKit(page, tag) {
  const CV = { bg: '1:8', surface: '1:9', muted: '1:10', border: '1:11', borderStrong: '1:12', fg: '1:13', fgMuted: '1:14', accent: '1:15', info: '1:17', warning: '1:18', accentSoft: '1:21', infoSoft: '1:22' };
  const VV = {};
  for (const [k, id] of Object.entries(CV)) {
    VV[k] = await figma.variables.getVariableByIdAsync('VariableID:' + id);
    if (!VV[k]) throw new Error('Variável color/' + k + ' não encontrada. Abra o arquivo "AI-DLC Workbench v2 — Telas".');
  }
  const P = (k) => figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }, 'color', VV[k]);
  for (const s of ['Regular', 'Medium', 'SemiBold']) await figma.loadFontAsync({ family: 'IBM Plex Sans', style: s });
  for (const s of ['Regular', 'Medium']) await figma.loadFontAsync({ family: 'JetBrains Mono', style: s });
  const CMP = {};
  async function comp(id) {
    if (!CMP[id]) { CMP[id] = await figma.getNodeByIdAsync(id); if (!CMP[id]) throw new Error('Componente ' + id + ' não encontrado.'); }
    return CMP[id];
  }
  const IC = { lock: '2:11', play: '2:15', eye: '2:19', check: '2:23', bot: '2:45', file: '2:55', info: '2:117', compare: '2:149', git: '36:413', sync: '36:430' };
  function T(s, o = {}) {
    const t = figma.createText();
    t.fontName = { family: o.mono ? 'JetBrains Mono' : 'IBM Plex Sans', style: o.w || 'Regular' };
    t.fontSize = o.size || 12; t.characters = s; t.fills = [P(o.c || 'fg')];
    t.lineHeight = { unit: 'PERCENT', value: 140 };
    return t;
  }
  function AL(dir, o = {}) {
    const f = figma.createFrame(); f.layoutMode = dir; f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'AUTO'; f.fills = [];
    for (const [k, v] of Object.entries(o)) f[k] = v;
    return f;
  }
  function put(parent, child, fill) {
    parent.appendChild(child);
    if (fill) { child.layoutSizingHorizontal = 'FILL'; if (child.type === 'TEXT') child.textAutoResize = 'HEIGHT'; }
    return child;
  }
  async function icon(key, color, size = 16) {
    const i = (await comp(IC[key])).createInstance(); i.resize(size, size);
    if (color) for (const v of i.findAll((n) => 'strokes' in n && n.strokes.length)) v.strokes = [P(color)];
    return i;
  }
  async function btn(label, variant = 'Primary') {
    const set = await comp('2:239');
    const v = set.children.find((c) => c.name === 'Variante=' + variant) || set.defaultVariant;
    const i = v.createInstance(); i.setProperties({ 'Label#2:0': label }); return i;
  }
  function card(o = {}) {
    const pad = o.pad ?? 12;
    const f = AL('VERTICAL', { itemSpacing: o.gap ?? 8, paddingTop: pad, paddingBottom: pad, paddingLeft: pad, paddingRight: pad });
    f.fills = [P(o.fill || 'surface')]; f.strokes = [P(o.stroke || 'border')]; f.strokeWeight = 1; f.cornerRadius = o.r ?? 6;
    if (o.name) f.name = o.name; return f;
  }
  async function row(parent, iconKey, iconColor, text, o = {}) {
    const r = AL('HORIZONTAL', { itemSpacing: 8 }); r.name = 'Linha'; put(parent, r, true);
    if (iconKey) r.appendChild(await icon(iconKey, iconColor, 14));
    put(r, T(text, o), true); return r;
  }
  async function chip(text, iconKey, fill, color) {
    const c = AL('HORIZONTAL', { itemSpacing: 4, paddingLeft: 6, paddingRight: 6, paddingTop: 2, paddingBottom: 2, counterAxisAlignItems: 'CENTER' });
    c.fills = [P(fill)]; c.cornerRadius = 10; c.name = 'Chip · ' + text;
    c.appendChild(await icon(iconKey, color, 12)); c.appendChild(T(text, { size: 10, mono: true, c: color, w: 'Medium' }));
    return c;
  }
  async function input(label, value, help, state = 'Padrão') {
    const set = await comp('2:262');
    const x = set.children.find((c) => c.name === 'Estado=' + state).createInstance();
    x.setProperties({ 'Label#2:5': label, 'Valor#2:9': value, 'Ajuda#2:13': help });
    for (const t of x.findAll((n) => n.type === 'TEXT' && n.characters === 'Texto de ajuda')) { await figma.loadFontAsync(t.fontName); t.characters = help; }
    return x;
  }
  async function actions(parent, list) {
    const r = AL('HORIZONTAL', { itemSpacing: 8, layoutWrap: 'WRAP', counterAxisSpacing: 8 }); r.name = 'Ações'; put(parent, r, true);
    for (const [l, v] of list) r.appendChild(await btn(l, v));
    return r;
  }
  function frame(name, x, y, w = 640) {
    const f = AL('VERTICAL', { itemSpacing: 16, paddingTop: 24, paddingBottom: 24, paddingLeft: 24, paddingRight: 24 });
    f.name = name; f.fills = [P('bg')]; f.strokes = [P('border')]; f.strokeWeight = 1;
    page.appendChild(f);
    f.counterAxisSizingMode = 'FIXED'; f.resize(w, 100); f.primaryAxisSizingMode = 'AUTO';
    f.x = x; f.y = y; f.setPluginData('tag', tag);
    return f;
  }
  function caption(text, x, y, w) {
    const t = T(text, { size: 12, w: 'Medium', c: 'fgMuted' }); page.appendChild(t);
    t.resize(w, 20); t.textAutoResize = 'HEIGHT'; t.x = x; t.y = y - t.height - 12; t.setPluginData('tag', tag);
    return t;
  }
  return { P, T, AL, put, icon, btn, card, row, chip, input, actions, frame, caption, comp };
}

async function buildScreens() {
  const page = await mergePages();
  await removeTagged(page);
  const { T, AL, put, card, row, chip, input, actions, frame, caption, comp } = await makeKit(page, TAG);

  let bottom = 0; for (const n of page.children) bottom = Math.max(bottom, n.y + n.height);
  const Y = bottom + 220; const made = [];

  { // 12b
    const f = frame('12b Configurações — Repositório Git', 0, Y);
    const hr = AL('HORIZONTAL', { itemSpacing: 8, counterAxisAlignItems: 'CENTER' }); put(f, hr, true);
    put(hr, T('Repositório Git', { size: 16, w: 'SemiBold' }), true); hr.appendChild(await chip('conectado', 'git', 'accentSoft', 'accent'));
    put(f, T('Todo o ciclo de vida (demandas, fases, artefatos, conversas e travas) fica em .aidlc/ neste repositório. Ações compartilhadas exigem repositório conectado.', { size: 12, c: 'fgMuted' }), true);
    const g = AL('HORIZONTAL', { itemSpacing: 12 }); put(f, g, true);
    put(g, await input('Repositório da squad', 'banco-ficticio/pix-artefatos', 'owner/repo ou URL de clone'), true);
    put(g, await input('Branch', 'main', 'Branch onde a squad publica'), true);
    const st = card({ gap: 6, name: 'Situação' }); put(f, st, true);
    for (const [ic, c, t] of [
      ['check', 'accent', 'Pasta aberta: pix-artefatos · remoto confere com a squad'],
      ['check', 'accent', 'Identidade git: Bruno (demo) · credenciais do próprio git (Keychain/SSH)'],
      ['sync', 'info', 'Último sync 15:40 · próximo em 60s · 0 commits pendentes'],
      ['info', 'info', 'Commit por ação: "aidlc: PIX-123 aprovou Inception" · pull --rebase antes, push depois'],
    ]) await row(st, ic, c, t, { size: 12 });
    await actions(f, [['Sincronizar agora', 'Primary'], ['Verificar novamente', 'Secondary'], ['Trocar repositório…', 'Ghost']]);
    await row(f, 'lock', 'fgMuted', 'A extensão nunca pede, mostra ou guarda token. Sem acesso, o git do usuário responde e o erro aparece aqui.', { size: 11, c: 'fgMuted' });
    caption('12b · Configurações → Repositório Git — repo e branch da squad, situação do sync de 60s e ações (RN-79..83)', 0, Y, 640);
    made.push(f);
  }
  { // 08b
    const f = frame('08b Editor de workflow — conversa com o PO na fase', 720, Y);
    put(f, T('Propriedades da fase · Discovery', { size: 16, w: 'SemiBold' }), true);
    const sel = (await comp('2:263')).createInstance(); sel.setProperties({ 'Label#2:17': 'Agente', 'Valor#2:18': 'Discovery Analyst · 1.2.0' }); put(f, sel, true);
    const tg = (await comp('2:286')).children.find((c) => c.name === 'Estado=Ligado').createInstance();
    tg.setProperties({ 'Label#2:22': 'Conversa com o PO antes de executar' }); put(f, tg, true);
    const rt = card({ fill: 'bg', gap: 3, pad: 10, name: 'Roteiro (textarea)' }); put(f, rt, true);
    put(rt, T('Roteiro de perguntas (uma por linha)', { size: 12, w: 'Medium' }), true);
    for (const q of [
      'Qual problema queremos resolver e para quem?',
      'Como isso acontece hoje? Quais são as dores do processo atual?',
      'Qual resultado esperamos e como saberemos que deu certo (métricas)?',
      'Quais regras de negócio, restrições regulatórias ou prazos existem?',
      'O que está fora do escopo desta demanda?',
      'Quem são os usuários e stakeholders impactados?',
      'Há dependências, riscos ou dúvidas já conhecidos?',
    ]) put(rt, T(q, { size: 11, mono: true, c: 'fgMuted' }), true);
    put(f, T('1 a 15 perguntas, 3 a 300 caracteres cada. Para concluir, o PO responde pelo menos min(3, nº de perguntas). O @aidlc usa o roteiro como guia; sem modelo disponível, pergunta na ordem.', { size: 11, c: 'fgMuted' }), true);
    await row(f, 'compare', 'info', 'Ao publicar, o diff da versão mostra "Discovery: roteiro alterado" e a validação aponta roteiro vazio ou inválido (RN-74).', { size: 12 });
    caption('08b · Editor de workflow → propriedades da fase — liga a conversa com o PO e edita o roteiro (RN-73, RN-74)', 720, Y, 640);
    made.push(f);
  }
  return made;
}

// ---------------------------------------------------------------- Figma Design: numeração em sequência (01–29) e reorganização
const RENUM = { '00': '01', '00a': '02', '00b': '03', '00c': '04', '14': '05', '14b': '06', '01': '07', '02': '08', '03': '09', '03b': '10', '15': '11', '15b': '12', '05': '13', '04': '14', '16': '15', '18': '16', '17': '17', '13': '18', '19': '19', '07': '20', '08': '21', '08b': '22', '09': '23', '10': '24', '11': '25', '11b': '26', '11c': '27', '12': '28', '12b': '29' };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i).padStart(2, '0'));
const ROWS = [
  { title: 'PRIMEIRO USO — telas 01 a 04 (cadastro obrigatório da squad)', nums: range(1, 4) },
  { title: 'SIDEBAR · REPOSITÓRIO E TRABALHO — telas 05 a 19', nums: range(5, 19) },
  { title: 'PAINEL · WORKFLOWS — telas 20 a 24', nums: range(20, 24) },
  { title: 'PAINEL · CATÁLOGO E CONFIGURAÇÕES — telas 25 a 29', nums: range(25, 29) },
];
const SCREENS_PAGE = '01 Telas (01–29)';
// Junta "01 Telas — Sidebar" e "02 Telas — Painel" numa única página; a página 02 é apagada quando fica vazia.
async function mergePages() {
  const p1 = figma.root.children.find((p) => /^01\b/.test(p.name));
  if (!p1) throw new Error('Página "01 Telas" não encontrada. Abra o arquivo "AI-DLC Workbench v2 — Telas".');
  await p1.loadAsync();
  await figma.setCurrentPageAsync(p1);
  const p2 = figma.root.children.find((p) => /^02\b/.test(p.name));
  if (p2) {
    await p2.loadAsync();
    for (const n of [...p2.children]) p1.appendChild(n);
    if (p2.children.length === 0) p2.remove();
  }
  p1.name = SCREENS_PAGE;
  return p1;
}
async function loadTextFonts(t) {
  const fonts = t.getRangeAllFontNames(0, Math.max(1, t.characters.length));
  for (const f of fonts) await figma.loadFontAsync(f);
}
// Retorna o número novo de um nó, renomeando-o uma única vez (pluginData 'num' evita renumerar de novo).
async function renumberNode(n) {
  const known = n.getPluginData('num');
  if (known) return known;
  const isText = n.type === 'TEXT';
  const src = isText ? n.characters : n.name;
  const m = src.match(isText ? /^(\d{2}[abc]?) · / : /^(\d{2}[abc]?) /);
  if (!m || !RENUM[m[1]]) return null;
  const num = RENUM[m[1]];
  if (isText) {
    await loadTextFonts(n);
    n.insertCharacters(0, num, 'AFTER');
    n.deleteCharacters(num.length, num.length + m[1].length);
    n.name = n.characters.slice(0, 24);
  } else n.name = num + n.name.slice(m[1].length);
  n.setPluginData('num', num);
  return num;
}
async function renumberAndLayout() {
  const pages = [await mergePages()];
  let moved = 0; let duplicated = 0;
  for (const page of pages) {
    // títulos de faixa antigos e textos soltos que sobraram em (0,0)
    for (const n of [...page.children]) {
      if (n.type !== 'TEXT') continue;
      const c = n.characters;
      if (c.startsWith('PRIMEIRO USO') || c.startsWith('v0.3 ·') || n.getPluginData('tag') === TAG + '-row') n.remove();
      else if (['PO', 'TL', 'Dev', 'QA'].includes(c) && n.width < 40) n.remove(); // rótulos soltos que sobraram fora das telas
    }
    // Cada número pode ter mais de uma tela (cópias coladas no arquivo). A mais antiga (menor id) é a oficial;
    // as outras vão para uma linha "Duplicadas" no fim, para revisão. Nada é apagado.
    const frames = {}; const caps = {}; let capFills = null;
    for (const n of [...page.children]) {
      if (n.type === 'FRAME') { const num = await renumberNode(n); if (num) (frames[num] = frames[num] || []).push(n); }
      else if (n.type === 'TEXT') { const num = await renumberNode(n); if (num) { (caps[num] = caps[num] || []).push(n); if (!capFills && Array.isArray(n.fills)) capFills = n.fills; } }
    }
    const idKey = (n) => n.id.split(':').map(Number);
    const older = (a, b) => { const [a1, a2] = idKey(a), [b1, b2] = idKey(b); return a1 - b1 || a2 - b2; };
    // Pareia cada tela com a legenda de mesmo número mais próxima (antes de mover qualquer coisa).
    const pairs = {};
    for (const [num, list] of Object.entries(frames)) {
      list.sort(older);
      const free = [...(caps[num] || [])];
      pairs[num] = list.map((f) => {
        let best = -1, bd = Infinity;
        free.forEach((c, i) => { const d = Math.hypot(c.x - f.x, c.y - f.y); if (d < bd) { bd = d; best = i; } });
        return { f, c: best >= 0 ? free.splice(best, 1)[0] : null };
      });
    }
    await figma.loadFontAsync({ family: 'IBM Plex Sans', style: 'SemiBold' });
    const place = async (p, x, fy) => {
      p.f.x = x; p.f.y = fy; moved++;
      if (p.c) {
        await loadTextFonts(p.c);
        p.c.textAutoResize = 'HEIGHT'; p.c.resize(Math.min(p.f.width, 1000), p.c.height);
        p.c.x = x; p.c.y = fy - p.c.height - 12;
      }
    };
    const header = (title, y) => {
      const h = figma.createText();
      h.fontName = { family: 'IBM Plex Sans', style: 'SemiBold' }; h.fontSize = 20; h.characters = title;
      if (capFills) h.fills = capFills;
      page.appendChild(h); h.x = 0; h.y = y; h.setPluginData('tag', TAG + '-row');
    };
    let y = 0;
    for (const row of ROWS) {
      header(row.title, y);
      let x = 0; let rowH = 0; const fy = y + 160;
      for (const num of row.nums) {
        const p = pairs[num] && pairs[num][0]; if (!p) continue;
        await place(p, x, fy);
        x += p.f.width + 80; rowH = Math.max(rowH, p.f.height);
      }
      y = fy + rowH + 240;
    }
    const extras = Object.keys(pairs).sort().flatMap((num) => pairs[num].slice(1));
    if (extras.length) {
      header('DUPLICADAS — ' + extras.length + ' cópia(s) de telas que já aparecem acima; confira e apague as que sobrarem', y);
      let x = 0; const fy = y + 160;
      for (const p of extras) { await place(p, x, fy); x += p.f.width + 80; }
      duplicated += extras.length;
    }
  }
  return { moved, duplicated };
}

// ---------------------------------------------------------------- 2.6: permissão por papel (RN-86..91)
// Troca o texto antigo do LocalBanner ("nada é enviado para GitHub, Teams ou LLM") no componente e nas instâncias.
async function updateBannerText() {
  let n = 0;
  for (const pg of figma.root.children) {
    await pg.loadAsync();
    for (const t of pg.findAll((x) => x.type === 'TEXT' && /nada é enviado para GitHub/i.test(x.characters))) {
      await loadTextFonts(t); t.characters = NEW_BANNER; n++;
    }
  }
  return n;
}
const bottomOf = (pg) => { let b = 0; for (const n of pg.children) b = Math.max(b, n.y + n.height); return b; };

async function buildPermissions() {
  const p0 = figma.root.children.find((p) => /^00\b/.test(p.name));
  if (!p0) throw new Error('Página "00 Fundamentos & Componentes" não encontrada.');
  const page = figma.root.children.find((p) => p.name === SCREENS_PAGE);
  await p0.loadAsync(); await page.loadAsync();
  await removeTagged(p0, TAG26); await removeTagged(page, TAG26);
  const K = await makeKit(page, TAG26);
  const { P, T, AL, put, icon, btn, card, frame, caption, comp } = K;
  const tag = (n) => { n.setPluginData('tag', TAG26); return n; };
  const propKey = (node, name) => Object.keys(node.componentProperties || node.componentPropertyDefinitions || {}).find((k) => k.split('#')[0] === name);

  // ---- componentes novos na página 00
  function compAL(name, dir, o = {}) {
    const c = figma.createComponent(); c.name = name; c.layoutMode = dir;
    c.primaryAxisSizingMode = 'AUTO'; c.counterAxisSizingMode = 'AUTO'; c.fills = [];
    for (const [k, v] of Object.entries(o)) c[k] = v;
    return c;
  }
  let cy = bottomOf(p0) + 200;
  const title = tag(T('PERMISSÃO POR PAPEL (2.6) — componentes novos (RN-86..91, PoC 0.4.0)', { size: 20, w: 'SemiBold' }));
  p0.appendChild(title); title.x = 0; title.y = cy; cy += 64;

  // Nota neutra: fundo muted, cadeado, texto 11 fg-muted
  const note = compAL('Nota neutra', 'HORIZONTAL', { itemSpacing: 8, paddingTop: 8, paddingBottom: 8, paddingLeft: 10, paddingRight: 10 });
  note.fills = [P('muted')]; note.strokes = [P('border')]; note.strokeWeight = 1; note.cornerRadius = 6;
  note.appendChild(await icon('lock', 'fgMuted', 14));
  const nt = T('Fase do TL para aprovar, rejeitar e devolver — você está como Dev (RN-87). A decisão fica com Bruno.', { size: 11, c: 'fgMuted' });
  p0.appendChild(note); note.primaryAxisSizingMode = 'FIXED'; note.resize(312, note.height);
  put(note, nt, true);
  const kNote = note.addComponentProperty('Texto', 'TEXT', nt.characters); nt.componentPropertyReferences = { characters: kNote };
  note.description = 'Aviso sem cor de estado: usado quando o papel do membro atual não permite a ação (RN-90).';
  tag(note); note.x = 0; note.y = cy;

  // Linha de vez da fase: Tipo=Sua vez (accent, Medium, ícone play) / Tipo=Outros (fg-muted, cadeado)
  async function turnVariant(kind) {
    const mine = kind === 'Sua vez';
    const c = compAL('Tipo=' + kind, 'HORIZONTAL', { itemSpacing: 6, paddingLeft: 34, counterAxisAlignItems: 'CENTER' });
    c.appendChild(await icon(mine ? 'play' : 'lock', mine ? 'accent' : 'fgMuted', 12));
    const t = T(mine ? 'Sua vez: revisar (TL)' : 'Vez do PO · Ana', { size: 11, w: mine ? 'Medium' : 'Regular', c: mine ? 'accent' : 'fgMuted' });
    t.name = 'Texto'; c.appendChild(t);
    p0.appendChild(c); return c;
  }
  const turnSet = figma.combineAsVariants([await turnVariant('Sua vez'), await turnVariant('Outros')], p0);
  turnSet.name = 'Linha de vez da fase';
  turnSet.layoutMode = 'VERTICAL'; turnSet.itemSpacing = 8; turnSet.primaryAxisSizingMode = 'AUTO'; turnSet.counterAxisSizingMode = 'AUTO';
  turnSet.paddingTop = turnSet.paddingBottom = turnSet.paddingLeft = turnSet.paddingRight = 12;
  turnSet.strokes = [P('border')]; turnSet.dashPattern = [4, 4]; turnSet.cornerRadius = 6;
  const kTurn = turnSet.addComponentProperty('Texto', 'TEXT', 'Sua vez: revisar (TL)');
  for (const v of turnSet.children) v.findOne((n) => n.type === 'TEXT').componentPropertyReferences = { characters: kTurn };
  turnSet.description = 'Abaixo de cada fase pronta ou em revisão. "Sua vez: executar|revisar (PAPEL)", "Vez do PAPEL · nomes" ou "Ninguém com o papel X na squad" (RN-89, RN-90).';
  tag(turnSet); turnSet.x = 360; turnSet.y = cy;

  // Badge "Sua vez" (mesma anatomia do Badge: ícone 12 + texto 11 Medium, pílula)
  const sv = compAL('Badge · Sua vez', 'HORIZONTAL', { itemSpacing: 4, paddingTop: 2, paddingBottom: 2, paddingLeft: 6, paddingRight: 8, counterAxisAlignItems: 'CENTER' });
  sv.fills = [P('accentSoft')]; sv.cornerRadius = 999;
  sv.appendChild(await icon('play', 'accent', 12)); sv.appendChild(T('Sua vez', { size: 11, w: 'Medium', c: 'accent' }));
  sv.description = 'Card da demanda quando o membro atual pode executar ou revisar uma fase do estágio atual (RN-90).';
  p0.appendChild(sv); tag(sv); sv.x = 720; sv.y = cy;

  // Botão desabilitado com tooltip do motivo
  const tip = compAL('Tooltip do motivo', 'VERTICAL', { paddingTop: 6, paddingBottom: 6, paddingLeft: 8, paddingRight: 8 });
  tip.fills = [P('surface')]; tip.strokes = [P('borderStrong')]; tip.strokeWeight = 1; tip.cornerRadius = 4;
  tip.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.45 }, offset: { x: 0, y: 8 }, radius: 24, spread: 0, visible: true, blendMode: 'NORMAL' }];
  const tt = T('Fase do PO para aprovar, rejeitar e devolver — você está como TL (RN-87)', { size: 11 });
  p0.appendChild(tip); tip.counterAxisSizingMode = 'FIXED'; tip.resize(260, tip.height); put(tip, tt, true);
  const kTip = tip.addComponentProperty('Texto', 'TEXT', tt.characters); tt.componentPropertyReferences = { characters: kTip };
  tip.description = 'Tooltip nativo (title) dos botões desabilitados por papel. O botão fica com opacidade 45% e cursor de ajuda.';
  tag(tip); tip.x = 900; tip.y = cy;

  // ---- instâncias
  const noteI = (text) => { const i = note.createInstance(); i.setProperties({ [kNote]: text }); return i; };
  const turnI = (kind, text) => { const i = turnSet.children.find((c) => c.name === 'Tipo=' + kind).createInstance(); i.setProperties({ [kTurn]: text }); return i; };
  const tipI = (text) => { const i = tip.createInstance(); i.setProperties({ [kTip]: text }); return i; };
  const off = (n) => { n.opacity = 0.45; n.name += ' (desabilitado)'; return n; };
  const BADGE = { 'Em revisão': '2:171', 'Pronta': '2:166', 'Aprovada': '2:176', 'Bloqueada': '2:161' };
  async function phaseRow(n, name, meta, status) {
    const r = (await comp('2:328')).createInstance();
    const set = {}; for (const [lbl, val] of [['Nº', String(n)], ['Nome', name], ['Meta', meta]]) { const k = propKey(r, lbl); if (k) set[k] = val; }
    r.setProperties(set);
    const b = r.findOne((x) => x.type === 'INSTANCE' && x.name === 'Status'); if (b) b.swapComponent(await comp(BADGE[status]));
    return r;
  }
  async function buttons(parent, list) {
    const r = AL('HORIZONTAL', { itemSpacing: 8, layoutWrap: 'WRAP', counterAxisSpacing: 8 }); r.name = 'Ações'; put(parent, r, true);
    for (const [l, v, disabled] of list) { const b = await btn(l, v); r.appendChild(disabled ? off(b) : b); }
    return r;
  }
  function text(parent, s, o) { return put(parent, T(s, o), true); }
  function hrow(parent, gap = 8) { const r = AL('HORIZONTAL', { itemSpacing: gap, counterAxisAlignItems: 'CENTER' }); put(parent, r, true); return r; }
  function block(parent) { const b = AL('VERTICAL', { itemSpacing: 6 }); put(parent, b, true); return b; }
  function who(f, s) { const r = hrow(f, 6); r.name = 'Quem é você'; return r.appendChild(T(s, { size: 11, mono: true, c: 'info' })); }

  // ---- faixa nas telas
  const Y0 = bottomOf(page) + 240;
  const header = tag(T('PERMISSÃO POR PAPEL (2.6) — estados das telas 07, 09–12, 14 e 19 (RN-86..91) · já implementados na PoC 0.4.0', { size: 20, w: 'SemiBold', c: 'fgMuted' }));
  page.appendChild(header); header.x = 0; header.y = Y0;
  const Y = Y0 + 160; const W = 360; const GAP = 80; const made = [];
  let x = 0;
  const next = (name, cap) => { const f = frame(name, x, Y, W); f.itemSpacing = 12; caption(cap, x, Y, W); made.push(f); x += W + GAP; return f; };

  { // P1 · 07 Demandas
    const f = next('P1 · Demandas — selo Sua vez', 'P1 · tela 07 Demandas como Bruno (TL): selo "Sua vez" no card (RN-90)');
    who(f, 'você: Bruno (TL)');
    text(f, 'Demandas', { size: 16, w: 'SemiBold' });
    for (const [id, wf, title, stage, mine] of [
      ['PIX-200', 'AI-DLC Padrão@v2', 'Pix por aproximação', 'Estágio 5 de 7 · Quality em revisão, Security Review pronta', true],
      ['PIX-123', 'AI-DLC Padrão@v1', 'Limite noturno do Pix', 'Estágio 3 de 7 · Solution Design em revisão (vez do PO)', false],
    ]) {
      const k = card({ name: 'Card · ' + id, gap: 6 }); put(f, k, true);
      const top = hrow(k, 8);
      top.appendChild(T(id, { size: 12, mono: true, w: 'Medium', c: 'info' }));
      put(top, T(wf, { size: 11, c: 'fgMuted' }), true);
      if (mine) top.appendChild(sv.createInstance());
      text(k, title, { size: 14, w: 'SemiBold' });
      text(k, stage, { size: 12, c: 'fgMuted' });
    }
  }
  { // P2 · 09/10 Lifecycle como TL
    const f = next('P2 · Lifecycle — vez do membro atual', 'P2 · telas 09/10 Lifecycle como Bruno (TL): "Sua vez" e Devolver bloqueado para quem não aprova (RN-86, RN-87, RN-90)');
    who(f, 'você: Bruno (TL)');
    text(f, 'PIX-200 · Estágio 5 de 7 · Validação', { size: 14, w: 'SemiBold' });
    let b = block(f); put(b, await phaseRow(5, 'Quality', 'QA executa · TL aprova', 'Em revisão'), true);
    b.appendChild(turnI('Sua vez', 'Sua vez: revisar (TL)')); await buttons(b, [['Revisar artefato', 'Primary']]);
    b = block(f); put(b, await phaseRow(6, 'Security Review', 'TL executa · PO aprova · opcional', 'Pronta'), true);
    b.appendChild(turnI('Sua vez', 'Sua vez: executar (TL)')); await buttons(b, [['Executar', 'Primary'], ['Pular', 'Ghost']]);
    b = block(f); put(b, await phaseRow(4, 'Solution Design', 'TL executa · PO aprova', 'Aprovada'), true);
    await buttons(b, [['Devolver', 'Secondary', true]]);
    b.appendChild(tipI('Fase do PO para aprovar, rejeitar e devolver — você está como TL (RN-87)'));
  }
  { // P3 · 09/10 Lifecycle como Dev
    const f = next('P3 · Lifecycle — vez de outra pessoa', 'P3 · telas 09/10 como Carla (Dev): "Vez do TL · Bruno", Executar desabilitado e "Ver artefato" no lugar de "Revisar" (RN-90)');
    who(f, 'você: Carla (Dev)');
    text(f, 'PIX-200 · Estágio 5 de 7 · Validação', { size: 14, w: 'SemiBold' });
    let b = block(f); put(b, await phaseRow(5, 'Quality', 'QA executa · TL aprova', 'Em revisão'), true);
    b.appendChild(turnI('Outros', 'Vez do TL · Bruno')); await buttons(b, [['Ver artefato', 'Secondary']]);
    b = block(f); put(b, await phaseRow(6, 'Security Review', 'TL executa · PO aprova · opcional', 'Pronta'), true);
    b.appendChild(turnI('Outros', 'Vez do TL · Bruno')); await buttons(b, [['Executar', 'Primary', true], ['Pular', 'Ghost', true]]);
    b.appendChild(tipI('Fase do TL para executar, editar e conversar — você está como Dev (RN-86)'));
    b = block(f); put(b, await phaseRow(8, 'Observability', 'SRE executa · TL aprova', 'Bloqueada'), true);
    b.appendChild(turnI('Outros', 'Ninguém com o papel SRE na squad · qualquer membro pode agir (RN-89)'));
  }
  { // P4 · 11/12 Discovery
    const f = next('P4 · Discovery — acompanhar sem responder', 'P4 · telas 11/12 Discovery como Bruno (TL): a conversa é do PO; o TL acompanha (RN-86)');
    who(f, 'você: Bruno (TL)');
    const b = block(f); put(b, await phaseRow(1, 'Discovery', 'PO executa · TL aprova', 'Pronta'), true);
    b.appendChild(turnI('Outros', 'Vez do PO · Ana'));
    const conv = card({ gap: 6, name: 'Conversa com o PO' }); put(f, conv, true);
    text(conv, 'Conversa com o PO · 2 de 7 respostas (mín. 3)', { size: 12, w: 'Medium' });
    text(conv, 'P: Como isso acontece hoje? Quais são as dores do processo atual?', { size: 11, c: 'fgMuted' });
    text(conv, 'Ana (PO) · 10:42 — Hoje o cliente digita o valor e confirma com senha; no transporte isso é lento.', { size: 11 });
    put(f, noteI('Fase do PO para executar, editar e conversar — você está como TL (RN-86). Você pode acompanhar a conversa, mas não responder.'), true);
    await buttons(f, [['Conversar no chat @aidlc', 'Primary', true], ['Questionário', 'Secondary', true], ['Gerar história', 'Secondary', true]]);
  }
  { // P5 · 14 Revisão do artefato
    const f = next('P5 · Artefato — decisão de outra pessoa', 'P5 · tela 14 Revisão do artefato como Carla (Dev): nota com o motivo e quem decide, no lugar de Aprovar/Rejeitar (RN-87)');
    who(f, 'você: Carla (Dev)');
    const h = hrow(f, 8); put(h, T('Quality · plano-de-testes.md v2', { size: 14, w: 'SemiBold' }), true); h.appendChild((await comp(BADGE['Em revisão'])).createInstance());
    text(f, 'QA Analyst 1.0.0 · skills: desenho-de-testes, regressão · AI-DLC Padrão v2', { size: 11, c: 'fgMuted' });
    const prev = card({ fill: 'surface', gap: 4, name: 'Prévia' }); put(f, prev, true);
    for (const l of ['# Plano de testes — PIX-200', '- Pagamento por aproximação até R$ 200', '- Limite noturno respeitado']) text(prev, l, { size: 11, mono: true, c: 'fgMuted' });
    await buttons(f, [['Abrir no editor', 'Secondary']]);
    put(f, noteI('Fase do TL para aprovar, rejeitar e devolver — você está como Dev (RN-87). A decisão fica com Bruno.'), true);
  }
  { // P6 · 19 Chat
    const f = next('P6 · Chat @aidlc — papel sem permissão', 'P6 · tela 19 Chat: /editar e /discovery respondem com o motivo quando o papel não permite (RN-91)');
    who(f, 'você: Bruno (TL)');
    const u = card({ fill: 'muted', gap: 4, name: 'Pedido' }); put(f, u, true);
    text(u, '@aidlc /editar PIX-1 inclua o limite por horário', { size: 12, mono: true });
    const r = card({ gap: 6, name: 'Resposta' }); put(f, r, true);
    const rh = hrow(r, 6); rh.appendChild(await icon('bot', 'fgMuted', 14)); rh.appendChild(T('@aidlc', { size: 12, w: 'Medium' }));
    put(r, noteI('Fase do PO para executar, editar e conversar — você está como TL (RN-86).'), true);
    text(r, 'Nada foi alterado: a trava e o arquivo continuam como estavam.', { size: 11, c: 'fgMuted' });
  }
  return { made, components: 4 };
}

// ---------------------------------------------------------------- entrada
if (typeof figma !== 'undefined') {
  (async () => {
    try {
      let msg;
      if (figma.editorType === 'figjam') msg = await buildFigJam();
      else {
        await buildScreens();
        const { duplicated } = await renumberAndLayout();
        const perm = await buildPermissions();
        const banners = await updateBannerText();
        figma.viewport.scrollAndZoomIntoView(perm.made);
        msg = 'Telas 01 a 29 em ordem; ' + perm.components + ' componentes de permissão na página 00; ' + perm.made.length + ' telas de estados de permissão (P1–P6); LocalBanner atualizado em ' + banners + ' texto(s)' + (duplicated ? '; ' + duplicated + ' cópia(s) duplicada(s) separadas no fim.' : '.');
      }
      figma.closePlugin(msg);
    } catch (err) {
      figma.closePlugin('Erro: ' + (err && err.message ? err.message : String(err)));
    }
  })();
}
