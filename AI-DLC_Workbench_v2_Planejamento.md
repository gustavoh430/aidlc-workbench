# AI-DLC Workbench v2 — Planejamento do workflow configurável

Versão do documento: 2.9 (2.8 + **tipos de artefato**: a saída da fase vira um contrato de seções; as skills escrevem só as próprias seções; as obrigatórias são validadas no fim — ver RN-100..104 e D-20) | 2.8: (2.7 + **agentes e skills reais e pipeline real**: instruções sem o limite de 300 caracteres e execução da fase no modelo do Copilot da máquina, agente e depois cada skill — ver RN-06, RN-42, RN-56, RN-57, RN-96..99 e D-19) | 2.7: (2.6 + **clone gerenciado**: o vínculo com o repositório da squad basta, e a pasta aberta no VS Code fica livre para o repositório do código — ver seções 2, 5.7, 7.6, 8.3, 10, 11 e 12) | 2.6: permissão por papel da fase e interface fiel ao Figma na PoC 0.4.0 (seções 5.8, 6, 7.7, 8) | 2.5 (repositório obrigatório para toda ação compartilhada, remoto divergente, aviso de "sem repositório" e telas/fluxos da v0.3) | Escopo: PoC local em VS Code | Interface: pt-BR
Base: `PLANEJAMENTO_EXTENSAO_VSCODE_AI_DLC.md` v1.0. Este documento substitui a v1 como plano de referência; restrições da v1 continuam valendo, salvo quando explicitamente alteradas aqui.

> Status: **refinamento em andamento, com duas PoCs experimentais** para validar as ideias antes da versão final:
> - `aidlc-workbench/` (v0.3.1): interface com as cores do tema do VS Code (`--vscode-*`). Congelada como referência.
> - `aidlc-workbench-figma/` (v0.5.0; a 0.5.0 traz o pipeline real e os tipos de artefato, planejamento 2.8 e 2.9): mesma base, com a interface seguindo estritamente o design system do Figma (seção 8), a **permissão por papel** (seção 5.8) e o **clone gerenciado** do repositório da squad (2.7, RN-92..95). IDs próprios (`aidlcFig.*`), instala ao lado da 0.3.1.
>
> Figma: Telas da sidebar da 2.5 (05, 06, 11, 12, 15–17, 19) já estão no Figma; as telas de painel 22 e 29 e os fluxos novos do FigJam (seção 7.6) estão especificados aqui e aguardam a próxima rodada no Figma (o limite de chamadas do plano Figma atual foi atingido). A renumeração, a página única de telas e essas duas telas são aplicadas pelo plugin local em `figma-plugin/`.

Artefatos de design (v2):
- Telas e componentes: [AI-DLC Workbench v2 — Telas](https://www.figma.com/design/hBWWeCTyccdiT24uHJQpcq) — duas páginas: `00 Fundamentos & Componentes` e `01 Telas (01–29)`, com todas as telas numeradas em sequência, na ordem da jornada (seção 8.3), em quatro faixas: primeiro uso (01–04), sidebar com repositório e trabalho (05–19), painel de workflows (20–24) e painel de catálogo e configurações (25–29). Cada tela traz na legenda as regras RN-xx que cobre.
- Fluxos: [AI-DLC Workbench v2 — Fluxos](https://www.figma.com/board/cA6JWz4vXjbATyADBOBq4J) (FigJam) — ciclo de vida da demanda com estágios em paralelo, estados da fase e do estágio, configuração do workflow com publicação por TL, migração, mapa de navegação, modelo de domínio, cadastro obrigatório da squad e marketplace.
- Limitação: o plano Figma atual permite um único modo de variáveis, então só o modo Dark foi criado. Na 0.3.1 os temas claro e alto contraste vêm do mapeamento para `--vscode-*`; na 0.4.0 a paleta Dark do Figma é fixa (seção 8.2). Os estados de permissão por papel (seção 5.8) ainda não estão no Figma.

---

## 1. O que muda em relação à v1

| Tema | v1 | v2 |
|---|---|---|
| Fases | 7 fases fixas no código (Discovery → Observability) | Fases definidas por um **Workflow** configurável; as 7 fases viram o template padrão `AI-DLC Padrão` |
| Paralelismo | Inexistente; uma fase por vez | Workflow é uma sequência de **Estágios**; fases do mesmo estágio rodam em paralelo |
| Agente por fase | Um simulador genérico | Cada fase aponta para um **Agente** do catálogo |
| Skills | Não existiam | Cada fase tem uma lista de **Skills** (capacidades) compatíveis com o agente; a ordem indica prioridade |
| Publicação de processo | — | Qualquer membro edita rascunhos; somente um membro com papel **TL** publica |
| Papéis | Lista fixa `PO/TL/Dev/QA/SRE` | Catálogo de papéis do workspace (padrão: PO, TL, Dev, QA, Delivery, SRE), editável |
| Artefato | Nome fixo por fase | Definido na fase (nome, tipo, entradas obrigatórias) |
| Mudança de processo | Exigia alterar código | Editar rascunho → validar → publicar nova versão; demandas existentes ficam fixadas na versão em que nasceram |
| Primeiro uso | Abria direto nas demandas de exemplo | **Cadastro da squad obrigatório**: nada é liberado até a squad ser cadastrada |
| Origem de agentes e skills | — | Criados localmente ou instalados de um **Marketplace** (simulado na PoC) |
| Quem age em cada fase | Qualquer pessoa | Papel **executor** executa, edita e conversa; papel **aprovador** aprova, rejeita e devolve (2.6, RN-86..88) |
| Rastreabilidade | Artefato com versão | Artefato com proveniência: workflow@versão, fase, agente@versão, skills@versão |

Princípio central: **configuração é dado versionado, execução é imutável**. Uma demanda nunca muda de processo "por baixo" sem uma ação explícita.

---

## 2. Objetivo e restrições (mantidas da v1)

- Validar navegação, gestão de demandas, fases, artefatos, execução simulada, aprovações, handoffs **e configuração do workflow**.
- Sem backend, banco, servidor, cloud runtime ou mensageria. **Alterado na 2.4:** o estado compartilhado (squad, catálogo, workflows publicados, demandas, artefatos e travas) fica no **repositório Git da squad**; o `context.globalState` guarda só o que é desta máquina (quem é você, rascunhos de workflow, eventos). **Alterado na 2.7:** na 0.4.0 a extensão mantém o **próprio clone** do repositório da squad, numa pasta dela (`globalStorage` do VS Code); a pasta aberta no VS Code pode ser qualquer uma, normalmente o repositório do código. Na 0.3.1 continua valendo a pasta aberta.
- PoC: dados fictícios. **Alterado na 2.4:** a extensão usa o `git` instalado (commit, push, pull, `ls-remote`) com as credenciais que o usuário já configurou, e o **modelo do Copilot** (`vscode.lm`) quando disponível. A extensão nunca pede, lê ou guarda senha ou token. Teams, MCP e pipeline continuam simulados ou fora.
- Agentes e skills na PoC são **metadados** (nome, descrição, versão, compatibilidade). **Alterado na 2.4:** com o Copilot disponível, a execução gera o artefato com o modelo a partir da orientação da fase, das skills, da conversa com o PO e das entradas aprovadas; sem Copilot, usa o template local. O progresso por skill continua simulado.
- O **Marketplace é simulado**: uma lista local e fictícia empacotada com a extensão. Buscar e instalar não fazem nenhuma requisição de rede. No produto final, a fonte passa a ser um registro real (repositório Git ou serviço do Harness).
- Produto futuro: GitHub como fonte oficial (workflows em `.aidlc/workflows/*.yaml`, catálogo vindo do Harness/OKF), Teams como canal.
- IntelliJ é a plataforma final; core continua independente da IDE. Há uma PoC do plugin em `aidlc-workbench-intellij/` que roda a v2 sem alterá-la (decisão D-IJ1).

---

## 3. Glossário

| Termo | Definição |
|---|---|
| **Workspace** | Configuração local: nome, repositórios (artefatos, Harness, OKF), branch, canal Teams, papéis, membros |
| **Papel (Role)** | Função de negócio (PO, TL, Dev…). Define quem executa e quem aprova uma fase. Demonstrativo na PoC |
| **Agente** | Unidade do catálogo que "executa" uma fase. Tem versão, descrição, papéis sugeridos e skills compatíveis |
| **Skill** | Capacidade reutilizável que o agente pode usar (ex.: `levantar-requisitos`, `gerar-casos-de-teste`). Tem versão, entradas, saídas e tags. Não é um passo de pipeline: a orquestração é do runtime real (Harness), fora da PoC |
| **Squad** | O time que usa a extensão: nome, repositórios, canal, papéis e membros. Cadastrá-la é o primeiro passo obrigatório |
| **Catálogo** | Agentes e skills **instalados** na squad e disponíveis para os workflows. Origem: `builtin` (fixture da PoC), `local` (criado pelo usuário), `marketplace` (instalado do marketplace) ou `harness` (futuro) |
| **Marketplace** | Vitrine de agentes e skills publicados por terceiros, de onde itens são buscados e instalados no catálogo. Simulado na PoC |
| **Workflow** | Template de processo: sequência ordenada de estágios |
| **Estágio** | Grupo de 1 a 4 fases que rodam em paralelo. O próximo estágio só libera quando todas as fases do estágio atual foram aprovadas ou puladas |
| **Versão de workflow** | Snapshot imutável publicado (`v1`, `v2`…). Só versões publicadas podem ser usadas por demandas |
| **Rascunho** | Cópia editável de um workflow. No máximo um rascunho por workflow |
| **Definição de fase** | Configuração de uma etapa: nome, papel executor, papel aprovador, agente, skills, entradas, artefato, política de aprovação, opcionalidade |
| **Demanda** | Item de trabalho. Fixada (pinned) em uma versão de workflow no momento da criação |
| **Instância de fase** | Estado de uma fase dentro de uma demanda (bloqueada, pronta, em revisão, aprovada, pulada) |
| **Artefato** | Documento Markdown gerado por uma fase, com versão e proveniência |
| **Handoff** | Registro da passagem de responsabilidade dos papéis de um estágio concluído para os papéis executores do próximo estágio |
| **Workflow derivado** | Cópia de um workflow (Duplicar) publicada como outro workflow, usada para casos especiais em vez de alterar agente/skills numa demanda |

---

## 4. Modelo de domínio

```mermaid
erDiagram
  WORKSPACE ||--o{ ROLE : define
  WORKSPACE ||--o{ MEMBER : possui
  MEMBER }o--|| ROLE : exerce
  CATALOG ||--o{ AGENT : contem
  CATALOG ||--o{ SKILL : contem
  MARKETPLACE_LISTING |o--o{ AGENT : "instalado como"
  MARKETPLACE_LISTING |o--o{ SKILL : "instalado como"
  AGENT }o--o{ SKILL : "compatível com"
  WORKFLOW ||--o{ WORKFLOW_VERSION : publica
  WORKFLOW ||--o| WORKFLOW_DRAFT : edita
  WORKFLOW_VERSION ||--|{ STAGE : ordena
  STAGE ||--|{ PHASE_DEF : "agrupa (paralelas)"
  PHASE_DEF }o--|| AGENT : usa
  PHASE_DEF }o--o{ SKILL : usa
  PHASE_DEF }o--|| ROLE : "executor/aprovador"
  DEMAND }o--|| WORKFLOW_VERSION : "fixada em"
  DEMAND ||--|{ PHASE_INSTANCE : contem
  PHASE_INSTANCE }o--|| PHASE_DEF : instancia
  PHASE_INSTANCE ||--o{ ARTIFACT : gera
  DEMAND ||--o{ EVENT : registra
```

### 4.1 Contratos (TypeScript como notação; a PoC continua em JS)

```ts
type ID = string;            // UUID v4 para novos registros
type ISO = string;           // data/hora ISO 8601 UTC

interface State {
  schemaVersion: 2;
  // marketplace NÃO fica no estado: é uma lista somente leitura empacotada com a extensão (MarketplaceListing[])
  workspace: Workspace;
  catalog: { agents: Agent[]; skills: Skill[] };
  workflows: Workflow[];
  demands: Demand[];
  events: Event[];           // retenção: últimos 500
}

interface Workspace {                  // = a squad
  name: string; repo: string; harness: string; okf: string; branch: string;
  channel: string; teamsSimulation: boolean;
  defaultWorkflowId: ID | null;
  roles: Role[]; members: Member[];
  currentMemberId: ID | null;          // "você": quem está usando a extensão
  setupStep: 1 | 2 | 3;                // passo do onboarding em andamento
  setupCompletedAt: ISO | null;        // null = cadastro pendente → tudo bloqueado (RN-65)
}
interface Role   { id: ID; key: string; name: string; builtin: boolean }        // key: 'PO','TL'...
interface Member { id: ID; name: string; roleId: ID; git: string; email: string }

interface Agent {
  id: ID; key: string; name: string; description: string; version: string;     // semver
  origin: 'builtin' | 'local' | 'marketplace' | 'harness';
  source?: MarketplaceSource;          // só quando origin = 'marketplace'
  suggestedRoleKeys: string[];
  compatibleSkillTags: string[];       // skill é compatível se tiver ao menos uma destas tags
  status: 'active' | 'deprecated';
}
interface Skill {
  id: ID; key: string; name: string; description: string; version: string;
  origin: 'builtin' | 'local' | 'marketplace' | 'harness';
  source?: MarketplaceSource;
  tags: string[]; inputs: string[]; outputs: string[];
  status: 'active' | 'deprecated';
}
interface MarketplaceSource { listingId: ID; publisher: string; installedAt: ISO }

interface MarketplaceListing {         // somente leitura, fictício na PoC
  id: ID; kind: 'agent' | 'skill'; key: string; name: string; description: string;
  version: string; changelog: string;
  publisher: { name: string; verified: boolean };
  tags: string[];                      // skill: tags; agente: área
  compatibleSkillTags?: string[];      // agente
  suggestedRoleKeys?: string[];        // agente
  recommendedSkillKeys?: string[];     // agente: skills sugeridas para instalar junto
  simulated: true;
}

interface Workflow {
  id: ID; key: string; name: string; description: string;
  versions: WorkflowVersion[];         // imutáveis, ordem crescente
  draft: WorkflowDraft | null;
  archived: boolean;
}
interface WorkflowVersion {
  number: number; publishedAt: ISO; changelog: string;
  publishedBy: { memberId: ID; name: string };   // membro com papel TL (RN-35)
  stages: Stage[];
}
interface WorkflowDraft { basedOn: number | null; updatedAt: ISO; stages: Stage[] }

interface Stage {
  id: ID;                              // estável entre versões
  name: string;                        // ex.: 'Validação'
  phases: PhaseDef[];                  // 1..4; rodam em paralelo; ordem só de exibição
}

interface PhaseDef {
  id: ID;                              // estável entre versões (base da migração)
  key: string;                         // slug único no workflow, ex.: 'solution-design'
  name: string;
  executorRoleId: ID;
  approverRoleId: ID;
  agent: { id: ID; version: string };  // versão travada na publicação
  skills: { id: ID; version: string }[]; // capacidades; ordem = prioridade sugerida; 0..8
  inputs: { phaseId: ID; required: boolean }[]; // somente fases de estágios anteriores
  artifact: { fileName: string; title: string; template: string };
  approval: { required: true; minApprovals: 1 };   // PoC: sempre 1 aprovação local
  optional: boolean;                   // pode ser pulada com justificativa
  guidance: string;                    // instrução exibida ao executor (texto puro)
}

type PhaseStatus = 'locked' | 'ready' | 'running' | 'review' | 'approved' | 'skipped';
interface Demand {
  id: ID; key: string; title: string; createdAt: ISO;
  workflow: { id: ID; version: number };
  phases: PhaseInstance[];             // todas as fases da versão fixada, achatadas
  currentStageId: ID | null;           // null quando done; derivável, guardado por conveniência
  status: 'active' | 'done';
}
interface PhaseInstance {
  phaseId: ID; status: PhaseStatus;
  artifacts: Artifact[];               // histórico; inclui rejeitados
  skippedReason?: string;
  run?: PhaseRun;                      // última execução (simulada); exibida no drill-down
}
interface PhaseRun {
  startedAt: ISO; finishedAt?: ISO;
  progress: number;                    // 0..100 da fase = progresso do agente
  steps: RunStep[];                    // 1 passo do agente + 1 por skill, na ordem de prioridade
}
interface RunStep {
  kind: 'agent' | 'skill'; refId: ID; name: string; version: string;
  status: 'queued' | 'running' | 'done';
  progress: number;                    // 0..100
}
interface Artifact {
  id: ID; version: number; fileName: string; content: string; createdAt: ISO;
  state: 'draft' | 'approved' | 'rejected';
  provenance: { workflowVersion: number; phaseKey: string;
                agent: string; skills: string[]; simulated: true };
  decision?: { by: string; at: ISO; note: string };
}
interface Event { id: ID; at: ISO; type: string; demandId?: ID; text: string; simulatedTeams: boolean }
```

### 4.2 Fixture inicial

- **Squad vazia na primeira execução**: `setupCompletedAt = null`, sem membros, nome, repositório ou workflow padrão. Papéis builtin já existem (PO, TL, Dev, QA, Delivery, SRE). O botão "Preencher com squad de exemplo" do onboarding carrega a squad fictícia "Squad Pix" (membros incluindo ao menos um TL), que o usuário revisa e conclui.
- Catálogo builtin (fictício), 7 agentes e ~14 skills:

| Agente | Skills compatíveis (exemplos) |
|---|---|
| Discovery Analyst | `mapear-problema`, `entrevistar-stakeholders`, `analisar-contexto` |
| Requirements Writer | `escrever-historias`, `criterios-de-aceite`, `priorizar-backlog` |
| Solution Architect | `desenhar-arquitetura`, `registrar-adr`, `avaliar-riscos` |
| Implementation Planner | `quebrar-tarefas`, `plano-de-implementacao` |
| QA Engineer | `gerar-casos-de-teste`, `relatorio-de-qualidade` |
| Release Coordinator | `plano-de-deploy`, `plano-de-rollback` |
| SRE Observer | `definir-slos`, `relatorio-de-observabilidade` |

- Workflow `AI-DLC Padrão` **v1** publicado: 7 estágios de uma fase cada (Discovery → Observability), papéis e artefatos idênticos à v1.
- Workflow `AI-DLC Padrão` **v2** publicado (exemplo de paralelismo): 7 estágios, 8 fases — Discovery · Inception · Solution Design · Engineering · **Validação = Quality (QA) ∥ Security Review (TL, opcional)** · Delivery · Observability.
- Workflow `Hotfix` **v1** publicado (processo curto, linear): Triagem (TL) → Correção (Dev) → Validação (QA) → Deploy (Delivery).
- Marketplace simulado (empacotado, fictício): 6 agentes (Threat Modeler, Accessibility Reviewer, Performance Analyst, Privacy Reviewer, Tech Writer, Code Reviewer) e 10 skills (`modelagem-de-ameacas`, `checklist-owasp`, `revisar-acessibilidade`, `testes-de-carga`, `mapear-dados-pessoais`, `documentar-api`, `revisar-codigo`, `checklist-lgpd`, `analisar-dependencias`, `gerar-changelog`). Publicadores fictícios, alguns marcados como verificados.
- `AI-DLC Padrão v2` usa o agente Threat Modeler e a skill `modelagem-de-ameacas` já instalados do marketplace, para a demo mostrar a origem `marketplace`.
- Demanda `PIX-123` fixada em `AI-DLC Padrão v1`, Discovery e Inception aprovados, Solution Design pronto.
- Demanda `PIX-200` fixada em `AI-DLC Padrão v2`, no estágio Validação: Quality em revisão, Security Review pronta.

---

## 5. Regras de negócio

Cada regra tem um ID para ser referenciada em testes (`RN-xx`) e nas telas.

### 5.0 Cadastro da squad (pré-requisito obrigatório)

- **RN-65** Enquanto a squad não estiver cadastrada (`setupCompletedAt = null`), a única funcionalidade disponível é o cadastro. A sidebar mostra só a tela de boas-vindas, o painel abre direto no onboarding e todo comando da extensão leva ao onboarding. O bloqueio não é só visual: o host recusa qualquer outra ação com o erro `SETUP_REQUIRED`.
- **RN-66** Para concluir são obrigatórios: nome da squad (2–60 caracteres), repositório de artefatos (`owner/repo`, fictício), workflow padrão (um workflow publicado), ao menos um membro com papel **TL** e a indicação de qual membro é **você**. Os demais campos (Harness, OKF, branch, canal Teams, simulação) são opcionais, com padrões (`main`, simulação ligada).
- **RN-67** O onboarding tem 3 passos: **1 Squad** (nome, repositórios, canal, workflow padrão) → **2 Equipe e papéis** (membros, papéis, "você") → **3 Revisar e concluir**. Cada passo é salvo ao avançar e pode ser revisitado; erros aparecem junto ao campo; **Concluir** só habilita com RN-66 atendida. "Preencher com squad de exemplo" carrega dados fictícios que o usuário revisa antes de concluir.
- **RN-68** Depois de concluído, os requisitos de RN-66 viram invariantes da tela Configurações e equipe: não é possível apagar o nome ou o repositório, remover o último TL ou remover o membro marcado como você (é preciso indicar outro antes). A edição é recusada com erro no campo; a squad nunca volta ao estado bloqueado por edição.
- **RN-69** Restaurar exemplo (RN-64) volta ao estado de primeira execução, com squad vazia e bloqueio ativo. Na migração de estado v1 → v2, os dados de workspace da v1 vêm preenchidos no onboarding, mas é preciso revisar e concluir.

### 5.1 Catálogo (agentes e skills)

- **RN-01** `key` de agente e de skill é única no catálogo, formato `kebab-case`, 3–48 caracteres.
- **RN-02** Uma skill é compatível com um agente se compartilha ao menos uma tag com `agent.compatibleSkillTags`.
- **RN-03** Itens `builtin`, `marketplace` e `harness` são somente leitura. Itens `local` podem ser editados. Qualquer item pode ser **duplicado como local** (nova `key`, versão `0.1.0`) para ser adaptado.
- **RN-04** Um item não pode ser removido se estiver referenciado por qualquer versão publicada não arquivada ou por qualquer rascunho. Pode ser marcado `deprecated`.
- **RN-05** Item `deprecated` não aparece como opção em novas seleções; referências existentes continuam válidas e exibem aviso.
- **RN-06** *(revisada na 2.8, D-19)* Criar agente ou skill local registra: `key`, nome (2–60), descrição (resumo, até 2.000), **instruções** (Markdown livre, até 100.000 caracteres: o prompt do agente ou o que a skill faz com o artefato), versão inicial `0.1.0`, tags (skill) ou tags de skills compatíveis, papéis sugeridos e **modelo preferido** opcional (agente). Itens builtin e do marketplace trazem instruções de exemplo, mostradas no detalhe do catálogo; "Duplicar como local" copia as instruções para edição. Continua sem campo de ferramenta, credencial ou endpoint.
- **RN-07** O marketplace é uma lista local, fictícia e somente leitura (simulada). Buscar filtra por texto, tipo (agente/skill), tag e publicador verificado, sem rede. Cada item mostra publicador, versão, changelog, tags e, se agente, skills compatíveis e recomendadas, além de indicar se já está instalado.
- **RN-08** Instalar exige confirmação que lista o que será adicionado ao catálogo. Instalar um agente oferece também suas skills recomendadas (marcadas por padrão, desmarcáveis). O item entra com `origin = 'marketplace'` e `source`. Se a `key` já existir no catálogo, a instalação é bloqueada (`CONFLICT`) com a opção de ver o item existente. Na PoC, nenhum conteúdo executável é instalado.
- **RN-09** Se o marketplace tiver versão mais nova de um item instalado, o catálogo mostra "Atualização disponível" com o changelog. Atualizar muda apenas a versão do catálogo: versões de workflow publicadas continuam com a versão travada (RN-31, RN-50), e rascunhos que usam o item mostram aviso até serem revisados. Desinstalar segue RN-04.

### 5.2 Edição de workflow

- **RN-10** Workflows publicados são imutáveis. Toda edição ocorre num rascunho, criado a partir da última versão (ou vazio, para workflow novo).
- **RN-11** No máximo um rascunho por workflow. Descartar rascunho exige confirmação.
- **RN-12** Um workflow tem de 1 a 10 estágios e de 1 a 15 fases no total. Cada estágio tem de 1 a 4 fases e um nome (1–40 caracteres).
- **RN-13** `key` e `artifact.fileName` de fase são únicos no workflow. `fileName` termina em `.md`.
- **RN-14** Toda fase tem exatamente um agente ativo, papel executor e papel aprovador existentes.
- **RN-15** Skills: 0 a 8 por fase, sem repetição, todas compatíveis com o agente da fase (RN-02). Ao trocar o agente, skills incompatíveis são marcadas e impedem a publicação até serem removidas ou substituídas.
- **RN-16** Entradas de uma fase só podem apontar para fases de **estágios anteriores**. Fases do mesmo estágio (paralelas) não podem depender umas das outras. Isso garante ausência de ciclos.
- **RN-17** Mover uma fase entre estágios, reordenar estágios ou remover fase/estágio invalida entradas que passem a apontar para o mesmo estágio, para frente ou para fase inexistente; o editor marca o erro, não corrige silenciosamente. Estágio que fica vazio é erro até receber uma fase ou ser removido.
- **RN-18** Uma fase só pode ser `optional` se nenhuma fase de estágio posterior a declarar como entrada `required`.
- **RN-19** Papel aprovador pode ser igual ao executor (aviso, não erro). Recomenda-se segregação.
- **RN-20** Se nenhum membro do workspace possui o papel executor ou aprovador de uma fase: aviso (a PoC permite que uma pessoa teste tudo).
- **RN-21** Reordenar estágios e mover fases entre estágios deve funcionar por arrastar **e** por botões/teclado (Mover para cima/baixo, Mover para estágio…) — WCAG 2.5.7.
- **RN-22** Estágio cujas fases são todas opcionais gera aviso (o estágio inteiro poderia ser pulado).
- **RN-23** A ordem das skills de uma fase indica prioridade sugerida e é exibida na proveniência; não define pipeline nem passagem de dados entre skills.
- **RN-24** Não existe ajuste de agente ou skills por demanda. Para um caso especial, duplica-se o workflow (workflow derivado), ajusta-se e publica-se.

### 5.3 Validação e publicação

- **RN-30** Publicar exige validação sem erros. Avisos não bloqueiam, mas são exibidos e precisam ser reconhecidos.
- **RN-31** Publicar cria `versão = última + 1`, trava as versões atuais de agente e skills em cada fase e grava changelog (obrigatório, 3–500 caracteres).
- **RN-32** Antes de publicar, a tela mostra o diff com a versão anterior: estágios e fases adicionados, removidos, movidos e alterados (agente, skills, papéis, entradas, artefato).
- **RN-33** Publicar não altera nenhuma demanda existente (RN-50).
- **RN-34** Arquivar um workflow impede novas demandas com ele; demandas em andamento continuam. O workflow padrão do workspace não pode ser arquivado.
- **RN-35** Qualquer membro pode criar e editar rascunhos. Publicar e arquivar exigem escolher um membro com papel **TL** como responsável (`publishedBy`). A squad sempre tem ao menos um TL (RN-66, RN-68). Na PoC isso é demonstrativo (não há autenticação); no produto final vira PR com aprovação obrigatória de TL.

### 5.4 Demandas e execução

- **RN-40** Criar demanda exige título (3–120 caracteres) e um workflow publicado não arquivado (padrão: `workspace.defaultWorkflowId`). A demanda é fixada na última versão desse workflow.
- **RN-41** Ao criar, todas as fases do primeiro estágio ficam `ready` e as demais `locked`.
- **RN-42** `run` só é permitido em fase `ready`. Gera artefato `draft` com conteúdo de exemplo a partir do template da fase, com proveniência (agente e skills da versão fixada), Passa a fase para `running` e executa uma **simulação com progresso** (RN-55..57); ao chegar a 100%, gera o artefato e muda a fase para `review`. Fases paralelas podem ser executadas em qualquer ordem e ao mesmo tempo, cada uma com seu progresso.
- **RN-55** **Drill-down por fase.** Toda fase do Lifecycle tem um botão pequeno de expandir (chevron, `aria-expanded`) que mostra, na mesma tela e abaixo da fase, o agente e as skills da versão fixada, cada um com seu status e porcentagem. Funciona em qualquer estado: antes de executar mostra "aguardando"; durante, o progresso ao vivo; depois, 100% e a duração. Mais de uma fase pode ficar expandida.
- **RN-56** **Indicador de progresso.** Fase, agente e cada skill exibem um anel de progresso determinado com a porcentagem ao lado ("Executando 62%"); nunca um spinner sem número. O agente passa pelas skills na ordem de prioridade (RN-23), sem passagem de dados; progresso da skill vai de 0 a 100; progresso do agente = média das skills (ou o próprio passo, se a fase não tiver skills); progresso da fase = progresso do agente. Status sempre com texto (Aguardando, Executando N%, Concluído). Com `prefers-reduced-motion`, o anel não anima, só atualiza; leitores de tela recebem `aria-live="polite"` a cada 25%.
- **RN-57** **Duração e interrupção.** *(2.8: com o pipeline real ligado, RN-96, cada passo dura o tempo da resposta do modelo e o progresso do passo acompanha o texto recebido; a simulação abaixo só vale com o pipeline desligado.)* Na PoC cada passo simulado dura de 2 a 4 segundos, só para demonstrar o progresso; nada é processado. Enquanto `running`, a fase oferece **Cancelar execução** (volta a `ready`, sem artefato). Se a extensão for recarregada durante a execução, a fase volta a `ready` com o evento "execução interrompida". Aprovar, rejeitar e pular não são permitidos em fase `running`.
- **RN-43** `run` é bloqueado se alguma entrada `required` da fase não estiver `approved`.
- **RN-44** `approve` só em `review` com artefato `draft`, com 1 aprovação: artefato vira `approved`, fase vira `approved`. Se ainda houver fases do estágio não concluídas, registra evento "aprovada; aguardando: …". Se o estágio ficou completo (todas `approved`/`skipped`), todas as fases do próximo estágio viram `ready` e é registrado um handoff para cada papel executor distinto do novo estágio.
- **RN-45** `reject` só em `review`, exige nota (3–500 caracteres): artefato vira `rejected` (preservado no histórico) e **somente essa fase** volta a `ready`. Fases irmãs do estágio e artefatos aprovados não mudam.
- **RN-46** `skip` só em fase `ready` marcada `optional`, exige justificativa; fase vira `skipped`, conta como concluída para fechar o estágio e registra evento.
- **RN-47** Quando o último estágio fica completo, a demanda vira `done`. Nenhuma ação de execução é permitida em demanda `done`. O handoff final é "conclusão para o time", nunca para papel inexistente.
- **RN-48** Uma ação conclui no máximo uma fase e libera no máximo um estágio. Progresso = (aprovadas + puladas) / total de fases; a interface mostra também "Estágio N de M".
- **RN-96** *(2.8)* **Pipeline real.** Com `aidlcFig.copilotGeneration` ligado (padrão), executar a fase chama o modelo do GitHub Copilot da máquina (`vscode.lm`), em sequência: (1) o **agente** escreve o artefato a partir das suas instruções, da demanda, da orientação da fase, da conversa com o PO e dos artefatos de entrada aprovados; (2) **cada skill**, na ordem do workflow, recebe as instruções do agente e as próprias, o mesmo contexto e o rascunho anterior, e devolve o artefato completo revisado. O resultado do último passo é o artefato `draft`.
- **RN-97** *(2.8)* **Modelo.** Usa a família do "modelo preferido" do agente; senão `aidlcFig.model`; senão o primeiro modelo do Copilot disponível. Na primeira execução o VS Code pede permissão para a extensão usar o Copilot.
- **RN-98** *(2.8)* **Falha explícita.** Sem modelo, sem permissão, limite do Copilot, resposta vazia ou mais de 3 min num passo: a fase volta a `ready`, sem artefato, com o motivo no histórico (`phase.failed`) e num aviso com "Tentar de novo", "Ver detalhes" e "Configurações". Não há mais queda silenciosa para o template. O template simulado só é usado com `aidlcFig.copilotGeneration` desligado.
- **RN-99** *(2.8)* **Rastreabilidade.** O artefato guarda na proveniência o modelo usado e os passos do pipeline (nome, caracteres, duração). O canal de saída "AI-DLC · Execução" registra cada passo.
- **RN-100** *(2.9)* **Tipo de artefato.** O catálogo tem uma terceira lista, "Tipos de artefato": chave, nome, descrição, formato (Markdown) e seções ordenadas (título, obrigatória, orientação; 1 a 30). Há 8 tipos de exemplo, somente leitura (Discovery, Histórias e critérios, Solution Design, Plano de implementação, Plano de testes, Modelo de ameaças, Plano de entrega, Observabilidade); "Duplicar como local" para adaptar. Tipo em uso por workflow não pode ser removido (RN-04).
- **RN-101** *(2.9)* **Tipo da fase.** No editor, cada fase escolhe o tipo: **Automático** (o tipo de exemplo pela chave da fase, ex.: `solution-design`), **Livre** (sem tipo e sem validação) ou um tipo do catálogo. Tipo inexistente é erro de publicação; deprecated é aviso. Mudança de tipo aparece no diff da versão.
- **RN-102** *(2.9)* **Skill dona de seções.** A skill declara as seções que escreve, no formato `tipo/seção` (checkboxes por tipo no formulário; as skills de exemplo já vêm mapeadas). No pipeline: o agente escreve o artefato inteiro, com as seções do tipo na ordem; cada skill com seções no tipo da fase reescreve **só essas seções**, que são mescladas no rascunho (ou inseridas na ordem do tipo); skill sem seções no tipo revisa o artefato inteiro (comportamento da 2.8).
- **RN-103** *(2.9)* **Validação do contrato.** No fim do pipeline, cada seção obrigatória precisa existir (título de nível 2) e ter conteúdo. Se faltar, há **uma** rodada de correção no modelo, só para as seções faltantes. O resultado fica na proveniência (`validation`) e aparece no artefato: "N seções obrigatórias ok" ou "Faltam: …". Não bloqueia a aprovação; o aprovador decide.
- **RN-104** *(2.9)* **Modo simulado com tipo.** Com o pipeline desligado, o template vira o esqueleto do tipo: título e uma seção por item, com a orientação de cada uma.
- **RN-49** Abrir artefato no editor cria documento Markdown **não salvo**; nada é escrito no workspace do usuário.

### 5.5 Versão fixada e migração

- **RN-50** A demanda usa sempre a versão de workflow em que foi criada, inclusive agente e skills travados nessa versão.
- **RN-51** Migrar uma demanda para versão mais nova é ação explícita, com pré-visualização. Mapeamento por `phaseId`.
- **RN-52** Migração é bloqueada se: (a) alguma fase `approved`/`skipped` ou em `review` não existir no destino; (b) no destino, alguma fase concluída ficar num estágio posterior a uma fase não concluída da demanda (concluída "antes do tempo"); (c) alguma fase concluída passar a exigir entrada `required` que não está aprovada.
- **RN-53** Na migração: fases concluídas mantêm artefatos e status; fases em `review` mantêm o rascunho; o estágio atual passa a ser o primeiro estágio do destino com fase não concluída, cujas fases não concluídas ficam `ready`; estágios posteriores ficam `locked`. Evento `demand.migrated` registra origem, destino e fases novas.
- **RN-54** Não há migração em massa na PoC.

### 5.6 Workspace, equipe, notificações e reset

- **RN-60** Papéis builtin não podem ser removidos; papéis locais só se não estiverem em uso por membros, rascunhos ou versões publicadas não arquivadas.
- **RN-61** Membro: nome 2–80, papel existente, GitHub `^[A-Za-z0-9-]{1,39}$`, e-mail com formato válido. Dados fictícios; aviso para não usar dados reais.
- **RN-62** Handoffs, aprovações, rejeições e conclusões geram mensagem aos colaboradores **pelo Teams, em segundo plano**. A extensão não tem tela de mensagens (não existe Inbox). Na PoC o envio é simulado: nenhuma requisição de rede; a mensagem é registrada no canal de saída do VS Code "AI-DLC · Teams (simulado)", só para verificação. No produto final, o envio é real para o canal e as pessoas do papel de destino.
- **RN-63** Eventos: horário ISO UTC, exibição em horário local, retenção dos 500 mais recentes, sem dados sensíveis.
- **RN-64** Reset restaura a fixture após diálogo modal nativo. Estado inválido ao carregar: mensagem com opções "Restaurar exemplo" ou "Exportar estado bruto" (documento não salvo); nunca apagar automaticamente.

---

### 5.7 Colaboração pelo Git, devolução, travas e discovery conversacional (2.4)

| RN | Regra |
|---|---|
| RN-70 | Uma fase **aprovada ou pulada** do estágio atual ou de estágios anteriores pode ser **devolvida** pelo papel aprovador da fase (RN-87; até a 2.5, por qualquer membro), com motivo de 3 a 500 caracteres. A fase volta a `ready`, o estágio dela volta a ser o atual e a demanda volta a `active`. Para fases em revisão, continua valendo Rejeitar (RN-45). |
| RN-71 | Ao devolver, todas as fases dos estágios **posteriores** voltam a `locked`; execuções em andamento nelas são canceladas; seus artefatos ficam no histórico como **substituídos**; o último artefato da fase devolvida fica como **devolvido**, com quem e o motivo. Colaboradores são avisados pelo Teams (simulado). |
| RN-72 | Se a fase devolvida for conversacional, a conversa com o PO é reaberta para complemento; as respostas anteriores são mantidas. |
| RN-73 | Uma fase marcada como **conversacional** (no padrão: Discovery) só executa depois de a conversa com o PO ser **concluída**, com ao menos `min(3, perguntas do roteiro)` respostas do PO. A conversa acontece no chat `@aidlc` do Copilot (o agente faz uma pergunta por vez, aprofunda respostas vagas e propõe concluir quando o roteiro está coberto) ou, sem Copilot, num questionário na sidebar. A transcrição vai para o artefato e para `conversas/<fase>.md`. |
| RN-74 | O roteiro de uma fase conversacional tem de 1 a 15 perguntas, cada uma com 3 a 300 caracteres. É configurado no editor de workflow e faz parte da versão publicada. |
| RN-75 | Quem **começa a editar** um artefato (fase em revisão ou devolvida) pega uma **trava**: arquivo `locks/<ID>/<fase>.json` com autor, base (versão do artefato) e validade, enviado ao repositório. Editar o arquivo no VS Code pega a trava automaticamente. |
| RN-76 | A trava vale **2 horas**. Enquanto existir trava de outra pessoa, ninguém mais edita, aprova ou rejeita aquele artefato; só quem tem a trava a libera antes de expirar. Trava vencida é ignorada. |
| RN-77 | Salvar a edição (Ctrl+S, ou "Publicar nova versão") cria a **versão N+1** em rascunho, volta a fase para revisão e libera a trava, desde que a trava seja sua e a versão base ainda seja a última. Caso contrário, nada é publicado e o VS Code mostra o **diff** entre o repositório e a sua edição para mesclar. Autosave não publica versão. |
| RN-78 | Toda ação compartilhada faz `pull` antes e `commit + push` depois. Se chegaram mudanças da equipe antes da ação, ela é recusada com `STALE_STATE` e a tela atualiza. Se o push for recusado por conflito no mesmo arquivo, a ação local é desfeita, o estado é recarregado do repositório e o usuário recebe `CONFLICT`. |
| RN-79 | A extensão nunca pede, lê ou guarda credenciais. Falhas de acesso ao remoto aparecem como aviso; o commit fica local ("push pendente") e o envio é tentado na próxima sincronização. |
| RN-80 | Vão para o repositório: squad (sem "quem é você"), catálogo, workflows **publicados**, demandas, estado das fases, histórico de artefatos com decisões, conversas e travas. Ficam só na máquina: quem é você, rascunhos de workflow, eventos, progresso de execução em andamento. |
| RN-81 | Ao criar a primeira demanda (ou em Configurações → Repositório), a extensão **valida**: pasta aberta, git instalado, pasta é repositório, identidade do Git, remoto `origin` acessível (`ls-remote`), correspondência com o repositório cadastrado na squad, branch e estrutura `.aidlc/`. Sem pasta: oferece abrir pasta ou clonar. Sem git na pasta: oferece inicializar (teste local). Estrutura ausente: **cria** (commit + push). Estrutura presente: **reutiliza**, e os dados do repositório substituem os locais. Pastas com a estrutura conectam sozinhas ao abrir o VS Code. |
| RN-82 | Quem está conectado ao repositório recebe a **atualização de status das demandas a cada 60 s** (fetch + pull). Mudanças da equipe viram eventos ("Atualização da equipe: …") e um aviso no VS Code. |
| RN-83 | Depois do cadastro da squad, **toda ação compartilhada** (criar demanda, executar, aprovar, rejeitar, pular, devolver, editar artefato, conversar, publicar workflow, catálogo) exige repositório conectado; sem ele o host responde `REPO_REQUIRED` e a interface abre o diálogo de conexão e repete a ação ao conectar. Exceções, que funcionam antes de conectar: salvar configurações, membros e papéis, e concluir o cadastro. Ações só locais (rascunhos, busca no marketplace, abrir artefato, testar Teams) nunca exigem. |
| RN-84 | Se o remoto da pasta aberta for **diferente** do repositório cadastrado na squad, a validação falha (não é só aviso) e oferece duas saídas: **clonar** o repositório da squad numa pasta escolhida, ou **adotar** o remoto aberto e atualizar a squad. Nada é gravado antes da escolha. |
| RN-85 | Enquanto não houver repositório conectado, a sidebar mostra um **banner fixo** ("o estado está só nesta máquina") e o selo do repositório fica em alerta; o diálogo de conexão aparece ao concluir o onboarding e ao abrir o VS Code. Ao criar a estrutura, as demandas que existem só nesta máquina são **levadas para o repositório por padrão** (opção desmarcável). O chat `@aidlc` sem repositório responde apenas com o botão "Conectar ao repositório". Se o modelo escolhido no chat não estiver disponível, a extensão usa um modelo do Copilot e, sem nenhum, segue o roteiro. |

**Clone gerenciado (2.7, PoC 0.4.0).** As regras RN-81 e RN-84 foram escritas para a pasta aberta no VS Code e continuam valendo assim na 0.3.1. Na 0.4.0 o vínculo é só o cadastro da squad:

| RN | Regra |
|---|---|
| RN-92 | O repositório de artefatos da squad aceita `owner/repo` (GitHub) ou a URL de clone (https, ssh, `git@`, `file://` ou caminho local para teste). A extensão clona esse repositório numa pasta **dela** (`globalStorage/repos/<slug>-<hash>/`) e passa a usar só esse clone. A pasta aberta no VS Code não importa: o dev abre o repositório do código. Trocar o repositório no cadastro aponta para outro clone e pede nova conexão. Substitui, na 0.4.0, a validação de "pasta aberta" (RN-81) e a escolha clonar/adotar (RN-84). |
| RN-93 | O clone usa primeiro o `git` direto, sem prompt, com a credencial já salva na máquina (Keychain, gerenciador de credenciais, agente SSH). Só quando falta credencial ele tenta a API do Git do VS Code, que mostra o login (ex.: GitHub), com tempo limite de 5 min. Cada passo e cada falha ficam no canal de saída "AI-DLC · Git". Depois, todo Git roda em segundo plano **sem prompt**: HTTPS sem terminal e SSH em modo batch. Sem credencial, a operação falha com aviso em vez de travar esperando senha. A extensão continua sem pedir nem guardar senha ou token (RN-79). |
| RN-94 | O clone é **só da extensão**. Se ficar num estado que ela não sabe continuar (rebase ou merge pela metade, conflito ao integrar a equipe, `.git` danificado), a extensão **guarda antes** o que não foi publicado (arquivos de `.aidlc/` alterados e commits locais que não chegaram ao remoto, como diff), abre tudo como **documentos não salvos** com um aviso e volta o clone ao estado do remoto. "Clonar de novo" (Configurações → Repositório) faz o mesmo e baixa o repositório outra vez. Nada é descartado sem aviso. |
| RN-95 | O clone não aparece no explorador. Para o **Copilot Agent** editar artefatos, ou para usar a busca, o explorador e o histórico do Git, "Adicionar artefatos ao workspace" coloca o clone como pasta extra ("AI-DLC · artefatos"); "Abrir numa nova janela" abre o clone sozinho. A trava (RN-75..77) e a publicação ao salvar continuam valendo nos dois casos. Os botões da sidebar, `@aidlc /abrir` e `@aidlc /editar` funcionam sem nada disso. |

Estrutura no repositório:

```
.aidlc/
  README.md
  squad.json                      squad, papéis e membros
  catalog.json                    agentes e skills
  workflows/<chave>/workflow.json metadados
  workflows/<chave>/v<N>.json     versões publicadas (imutáveis)
  demands/<ID>/demand.json        demanda e versão fixada
  demands/<ID>/phases/<fase>.json estado, execução, histórico de artefatos e decisões
  demands/<ID>/artefatos/*.md     última versão de cada artefato (editável com trava)
  demands/<ID>/conversas/<fase>.md conversa com o PO
  locks/<ID>/<fase>.json          travas de edição
```

Chat `@aidlc` (Copilot): `/discovery <ID>` (conversa com o PO), `/status`, `/abrir <ID> [fase]` (abre o arquivo real do artefato), `/editar <ID> [fase] <pedido>` (pega a trava, o modelo reescreve, o usuário revisa e salva). O Copilot Edits/Agent também pode alterar os arquivos de `artefatos/` diretamente; as RN-75..77 valem igual.

### 5.8 Permissão por papel da fase (2.6)

Cada fase do workflow já tinha um papel executor e um aprovador (`executorRoleId`, `approverRoleId`), usados só em avisos e rótulos. A partir da 2.6 eles definem quem pode agir na fase. A pessoa é o membro indicado em "quem é você".

| RN | Regra |
|---|---|
| RN-86 | Só o **papel executor** da fase executa (`phase.run`), cancela (`phase.cancel`), edita o artefato (`artifact.lock`, `artifact.saveVersion`, edição do arquivo, `@aidlc /editar`) e conduz a conversa de discovery (`discovery.*`, chat e questionário). |
| RN-87 | Só o **papel aprovador** da fase aprova (`phase.approve`), rejeita (`phase.reject`) e devolve (`phase.reopen`). |
| RN-88 | Pular uma fase opcional (`phase.skip`) é permitido ao executor **ou** ao aprovador. |
| RN-89 | Se **nenhum membro** da squad tem o papel exigido, qualquer membro pode agir, e a interface avisa ("Ninguém com o papel X na squad"). Assim uma fase nunca fica sem dono. |
| RN-90 | Ver é livre: lifecycle, artefatos, histórico e conversas aparecem para todos. A interface mostra de quem é a vez em cada fase pronta ou em revisão ("Sua vez: revisar (TL)" ou "Vez do PO · Ana"), marca o card da demanda com **Sua vez** e desabilita os controles sem permissão, com o motivo no tooltip. |
| RN-91 | O host verifica a permissão **antes** das demais regras e recusa com `FORBIDDEN` e a frase do motivo ("Fase do TL para aprovar, rejeitar e devolver — você está como Dev"). A verificação vale para a sidebar, o chat `@aidlc` e a edição direta do arquivo no VS Code. A trava de edição (RN-75..77) continua valendo por cima: entre pessoas do mesmo papel, e entre quem edita e quem aprova. |

Limites conhecidos na PoC: "quem é você" é autodeclarado e fica só na máquina (RN-80), então a permissão organiza o fluxo mas não é controle de acesso; no produto final o papel viria do login (GitHub/SSO) e de proteção de branch/PR. Ausências (delegar ou assumir uma fase com justificativa) ficam em aberto (seção 12).

## 6. Ações (protocolo webview ↔ host)

Webview envia `{ requestId, action, payload, stateRevision }`. Host responde `{ type: 'state', requestId, state, revision }` ou `{ type: 'error', requestId, code, message }`. Host valida tipos, tamanhos, enumerações, IDs e regras antes de aplicar. Ações com `stateRevision` desatualizado retornam `STALE_STATE`.

| Grupo | Ação | Regras |
|---|---|---|
| Sessão | `ready` (resposta inclui `setupRequired`) | RN-65 |
| Onboarding | `setup.save(step, data)`, `setup.fillExample`, `setup.complete` | RN-65..69 |
| Demandas | `demand.create(title, workflowId)`, `demand.migrate(id, toVersion)` | RN-40/41, RN-51..53 |
| Execução | `phase.run`, `phase.cancel`, `phase.approve`, `phase.reject(note)`, `phase.skip(reason)`, `phase.reopen(reason)` (todas com `demandId, phaseId`) | RN-42..48, RN-55..57, RN-70..72, RN-86..88 |
| Colaboração | `artifact.lock`, `artifact.unlock`, `artifact.saveVersion(content, baseVersion, via)`, `discovery.ask(text)`, `discovery.answer(text)`, `discovery.answers(answers[])`, `discovery.complete`, `discovery.reopen` (todas com `demandId, phaseId`) | RN-73..77, RN-86 |
| Repositório | `repo.check`, `repo.init`, `repo.connect(adopt, includeLocal)`, `repo.sync` | RN-78..85 |
| Artefatos | `artifact.open(demandId, artifactId)` | RN-49 |
| Workflows | `workflow.create`, `workflow.duplicate`, `workflow.archive(publisherId)`, `draft.open`, `draft.update(stages)`, `draft.discard`, `draft.validate`, `draft.publish(changelog, publisherId)` | RN-10..35 |
| Catálogo | `agent.save`, `agent.deprecate`, `agent.remove`, `skill.save`, `skill.deprecate`, `skill.remove`, `item.duplicateAsLocal(id)` | RN-01..06 |
| Marketplace | `marketplace.search(query, kind, tags, verifiedOnly)`, `marketplace.install(listingId, recommendedSkillIds[])`, `marketplace.update(itemId)` | RN-07..09 |
| Workspace | `settings.save`, `role.save`, `role.remove`, `member.save`, `member.remove`, `teams.test`, `reset` | RN-60..64 |

Durante uma execução, o host envia mensagens `{ type: 'progress', demandId, phaseId, run }` (no máximo a cada 250 ms) para atualizar anéis e porcentagens sem recarregar o estado inteiro.

Códigos de erro: `VALIDATION`, `NOT_FOUND`, `INVALID_TRANSITION`, `IN_USE`, `CONFLICT`, `SETUP_REQUIRED`, `STALE_STATE`, `REPO_REQUIRED`, `FORBIDDEN` (2.6, papel sem permissão na fase), `PERSISTENCE_FAILED`, `UNKNOWN_ACTION`.

O estado enviado às webviews inclui `permissions[demandId][phaseId] = { execute, approve, skip }`, cada um com `{ ok, reason, unstaffed }`, calculado no host para o membro atual (RN-90).

Com a squad pendente, o host aceita apenas `ready`, `setup.*` e `reset`; qualquer outra ação retorna `SETUP_REQUIRED` (RN-65).

---

## 7. Fluxos

### 7.0 Primeiro uso: cadastro obrigatório da squad

```mermaid
flowchart TD
  A([Abrir a extensão]) --> B{Squad cadastrada?}
  B -->|Sim| Z([Demandas e demais funcionalidades])
  B -->|Não| C[Sidebar: boas-vindas; abas e comandos bloqueados]
  C --> D[Painel: onboarding]
  D --> E[Passo 1 Squad: nome, repositórios, canal, workflow padrão]
  E --> F[Passo 2 Equipe e papéis: membros, papéis, quem é você]
  F --> G[Passo 3 Revisar]
  D -.->|Preencher com squad de exemplo| G
  G --> H{RN-66 atendida? Nome, repo, workflow, 1 TL, você}
  H -->|Não| I[Erros junto ao campo; voltar ao passo] --> E
  H -->|Sim| J[Concluir: setupCompletedAt gravado]
  J --> Z
```

### 7.1 Ciclo de vida da demanda (estágios, guiado pela versão fixada)

```mermaid
flowchart TD
  A([Início]) --> B[Criar demanda: título + workflow]
  B --> C[Fixar na última versão publicada]
  C --> D[Fases do 1º estágio = ready]
  D --> E{Fases do estágio atual}
  E -->|para cada fase, em qualquer ordem| F[Executar agente simulado]
  F --> G[Artefato draft + proveniência]
  G --> H[Revisar no editor]
  H --> I{Decisão do aprovador}
  I -->|Rejeitar + nota| J[Só esta fase volta a ready] --> E
  I -->|Aprovar| K[Fase approved]
  E -->|Fase opcional: pular + justificativa| L[Fase skipped]
  K --> M{Estágio completo?}
  L --> M
  M -->|Não| W[Evento: aguardando fases irmãs] --> E
  M -->|Sim| X{Último estágio?}
  X -->|Não| N[Próximo estágio: todas as fases ready + handoff por papel] --> E
  X -->|Sim| O([Demanda done + conclusão para o time])
```

### 7.2 Máquina de estados da fase

```mermaid
stateDiagram-v2
  [*] --> locked
  locked --> ready: estágio anterior completo
  ready --> running: run (entradas obrigatórias aprovadas)
  running --> ready: cancelar ou interrupção
  running --> review: progresso 100%, artefato gerado
  review --> ready: reject (nota)
  review --> approved: approve
  ready --> skipped: skip (somente opcional)
  ready --> conversa: fase conversacional sem conversa concluída
  conversa --> ready: conversa concluída (mín. de respostas)
  review --> review: editar com trava e salvar (vN+1)
  approved --> ready: devolver (motivo)
  skipped --> ready: devolver (motivo)
  approved --> locked: estágio anterior devolvido
  approved --> [*]
  skipped --> [*]
```

Na 2.5: `conversa` é a espera pela conversa com o PO (RN-73); "devolver" vale para fases aprovadas ou puladas (RN-70); quando um estágio anterior é devolvido, as fases posteriores voltam a `locked` (RN-71).

Na 2.6, cada transição tem dono (RN-86..88): `run`, cancelar, conversa e "editar com trava" são do **executor**; `approve`, `reject` e "devolver" são do **aprovador**; `skip` é de qualquer um dos dois. Fluxo na seção 7.7.

### 7.3 Configurar workflow (rascunho → publicação)

```mermaid
flowchart TD
  A([Workflows]) --> B{Workflow existe?}
  B -->|Não| C[Criar: em branco, a partir de template ou duplicar]
  B -->|Sim| D[Abrir rascunho a partir da última versão]
  C --> E[Editor de workflow]
  D --> E
  E --> F[Adicionar / remover / reordenar estágios; mover fases entre estágios]
  E --> G[Configurar fase: papéis, agente, skills, entradas, artefato, opcional]
  G --> H[Selecionar agente no catálogo]
  H --> I[Skills filtradas por compatibilidade]
  F --> J[Validação contínua]
  I --> J
  J --> K{Erros?}
  K -->|Sim| E
  K -->|Não| L[Revisar diff + avisos]
  L --> M[Changelog + escolher TL responsável]
  M --> N[Publicar vN+1]
  N --> O([Novas demandas usam vN+1; existentes ficam fixadas])
```

### 7.4 Migração de demanda para nova versão

```mermaid
flowchart TD
  A([Lifecycle da demanda]) --> B[Banner: nova versão disponível]
  B --> C[Pré-visualizar mapeamento por phaseId]
  C --> D{RN-52 bloqueia?}
  D -->|Sim| E[Explicar motivo; manter versão atual]
  D -->|Não| F[Confirmar migração]
  F --> G[Aplicar RN-53 + evento demand.migrated]
```

### 7.4b Obter agentes e skills: criar ou instalar do marketplace

```mermaid
flowchart TD
  A([Catálogo ou Seletor de agente]) --> B{Como obter?}
  B -->|Criar| C[Formulário de agente/skill local, só metadados]
  B -->|Duplicar| D[Duplicar item existente como local]
  B -->|Buscar| E[Marketplace simulado: texto, tipo, tag, verificado]
  E --> F[Detalhe: publicador, versão, changelog, compatibilidade]
  F --> G{Key já existe no catálogo?}
  G -->|Sim| H[Bloqueado: CONFLICT; ver item existente]
  G -->|Não| I[Confirmar instalação + skills recomendadas]
  C --> J[Item no catálogo]
  D --> J
  I --> J
  J --> K([Disponível no seletor de agente e skills dos rascunhos])
```

### 7.5 Mapa de navegação

```mermaid
flowchart LR
  G0{Squad cadastrada?} -->|Não| OB[01 Boas-vindas → 02–04 Onboarding]
  OB --> D
  G0 -->|Sim| D
  subgraph Sidebar
    D[Demandas] --> L[Lifecycle]
    L --> AR[Artefatos]
    L --> AG[Agente da fase]
  end
  subgraph Painel amplo
    W[Workflows] --> WE[Editor de workflow]
    WE --> PS[Seletor de agente/skills]
    WE --> PB[Validar e publicar]
    C[Catálogo] --> MK[Marketplace]
    C --> CR[Criar agente/skill]
    PS --> MK
    S[Configurações e equipe]
  end
  L -->|Nova versão| M[Migrar demanda]
  D -->|Nova demanda| ND[Formulário + escolha de workflow]
```

Até a squad ser cadastrada, só o onboarding é acessível (RN-65). Depois, a sidebar foca no **trabalho** (demandas e execução). O painel amplo foca na **configuração** (workflows, catálogo, workspace), que precisa de largura. Ambos compartilham o mesmo estado via host.

### 7.6 Colaboração pelo Git (2.5)

Estes fluxos também devem ser levados ao FigJam (pendente pelo limite do plano Figma).

**Conectar e validar o repositório (RN-81, RN-83..85)** — fluxo da 0.3.1 (pasta aberta). Na 0.4.0 vale o fluxo do clone gerenciado, logo abaixo.

```mermaid
flowchart LR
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
  I --> Z
```

**Conectar com clone gerenciado (2.7, RN-92..95, PoC 0.4.0)**

```mermaid
flowchart LR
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
  H --> I["Opcional: adicionar artefatos ao workspace (Copilot Agent, busca)"]
```

**Ação compartilhada e sincronização de 60 s (RN-78, RN-82)**

```mermaid
flowchart LR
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
  T -- "sim" --> U["Mescla com execuções locais e avisa: Atualização da equipe"]
```

**Editar artefato com trava (RN-75..77)**

```mermaid
flowchart LR
  A["Editar (sidebar, editor ou @aidlc /editar)"] --> B{"Trava de outra pessoa válida?"}
  B -- "sim" --> B1["Bloqueado: só leitura, decisões ocultas"]
  B -- "não" --> C["Pega a trava 2h: locks/ID/fase.json, push"]
  C --> D["Edita o arquivo em artefatos/"]
  D --> E{"Salvou manualmente?"}
  E -- "autosave" --> D
  E -- "sim" --> F{"Base ainda é a última versão?"}
  F -- "sim" --> G["Cria vN+1 em revisão, libera a trava"]
  F -- "não" --> H["Conflito: abre diff repo x edição"]
  C --> L["Liberar ou expirar"]
```

**Devolver fase (RN-70..72)**

```mermaid
flowchart LR
  A["Fase aprovada ou pulada"] --> B["Devolver + motivo"]
  B --> C["Fase volta a pronta; estágio dela vira o atual"]
  C --> D["Fases de estágios posteriores: bloqueadas, execuções canceladas"]
  D --> E["Artefatos posteriores: substituídos; o da fase: devolvido"]
  E --> F{"Fase conversacional?"}
  F -- "sim" --> G["Conversa reaberta para complemento"]
  F -- "não" --> H["Pronta para refazer"]
  G --> H
  H --> I["Commit, push e aviso no Teams (simulado)"]
```

**Discovery conversacional (RN-73, RN-74)**

```mermaid
flowchart LR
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
  J --> K["Artefato em revisão"]
```

### 7.7 Quem pode agir na fase (2.6)

```mermaid
flowchart LR
  A["Ação na fase (sidebar, chat @aidlc ou editor)"] --> B{"Membro atual tem o papel exigido?"}
  B -- "executar, editar, conversar" --> C{"É o papel executor?"}
  B -- "aprovar, rejeitar, devolver" --> D{"É o papel aprovador?"}
  B -- "pular" --> E{"Executor ou aprovador?"}
  C -- "não" --> N{"Alguém da squad tem o papel?"}
  D -- "não" --> N
  E -- "não" --> N
  N -- "sim" --> X["FORBIDDEN: botão desabilitado com o motivo; 'Vez do PAPEL · nomes'"]
  N -- "não" --> OK["Permitido, com aviso 'ninguém com o papel'"]
  C -- "sim" --> OK
  D -- "sim" --> OK
  E -- "sim" --> OK
  OK --> T{"Trava de outra pessoa válida? (RN-76)"}
  T -- "sim" --> Y["CONFLICT: espera publicar, liberar ou expirar"]
  T -- "não" --> R["Regras da transição (RN-42..48, RN-70..77)"]
```

---

## 8. UX/UI

Direção obtida com a skill **ui-ux-pro-max** (`--design-system`, densidade 8, variância 3, motion 2):

- Padrão: **App Shell** — navegação lateral, barra de filtros, faixa de status, lista principal e painel de detalhe.
- Estilo: **Minimalismo / Swiss** — superfícies neutras, bordas 1px, hierarquia tipográfica clara, badges semânticos.
- Paleta de referência (dark-first): fundo `#0F172A`, card `#1B2336`, muted `#272F42`, borda `#475569`, texto `#F8FAFC`, texto secundário `#94A3B8`, ação/sucesso `#22C55E`, destrutivo `#EF4444`. Na **0.3.1** a extensão mapeia para `--vscode-*`; na **0.4.0** usa os tokens do Figma literalmente (ver 8.2 e D-16).
- Tipografia: IBM Plex Sans (texto) e JetBrains Mono (IDs, chaves, versões). Na 0.3.1, `--vscode-font-family` e `--vscode-editor-font-family`; na 0.4.0, as duas fontes vão empacotadas na extensão (`media/fonts`, woff2, subconjunto latino, licença SIL OFL 1.1), sem CDN.
- Ícones: Lucide 24px, traço 2, exibidos a 12–16px (0.4.0; a 0.3.1 usa ícones próprios de 16px).
- Densidade: grid 4/8px, espaçamento 8–32px. Movimento: transições de 150–200ms, respeitar `prefers-reduced-motion`.

### 8.1 Regras de UX aplicadas

| Regra (ui-ux-pro-max) | Aplicação |
|---|---|
| Dragging Movements (WCAG 2.5.7) | Reordenar fases e skills por arrastar **e** por botões Mover para cima/baixo |
| Progress Indicators | Lifecycle mostra "Estágio 3 de 7" e barra de progresso; cada fase, agente e skill em execução mostra anel determinado com porcentagem |
| Confirmation Dialogs | Reset, descartar rascunho, remover fase, migrar demanda e publicar pedem confirmação |
| Confirmation Messages | Toast após salvar, publicar, aprovar |
| Empty States | Toda lista vazia explica e oferece ação ("Nenhum workflow. Criar a partir do AI-DLC Padrão") |
| Visible labels / erro junto ao campo | Formulários com label visível e erro abaixo do campo; resumo de erros no topo da validação |
| Status não depende só de cor | Badges com ícone + texto (Bloqueada, Pronta, Em revisão, Aprovada, Pulada) |
| Foco visível e navegação por teclado | Anel de foco de 2px (`--vscode-focusBorder` na 0.3.1, token `focus` na 0.4.0), ordem de tab lógica, atalhos documentados |
| Controles desabilitados explicam o motivo | Botões sem permissão de papel ficam desabilitados com o motivo no tooltip e uma linha "Vez do PAPEL · nomes" na fase (RN-90) |

### 8.2 Tokens e componentes

Tokens da coleção `Tokens` do Figma (modo Dark) e como cada PoC os aplica:

| Token Figma | Valor (Dark) | 0.4.0 (`aidlc-workbench-figma`) | 0.3.1 (`aidlc-workbench`) |
|---|---|---|---|
| bg | `#0F172A` | `--bg` | `--vscode-sideBar-background` / `--vscode-editor-background` |
| surface | `#1B2336` | `--surface` | `--vscode-editorWidget-background` |
| muted | `#272F42` | `--muted` | `--vscode-input-background` |
| border / border-strong | `#334155` / `#475569` | `--border` / `--border-strong` | `--vscode-widget-border` / `--vscode-input-border` |
| fg / fg-muted | `#F8FAFC` / `#94A3B8` | `--fg` / `--fg-muted` | `--vscode-foreground` / `--vscode-descriptionForeground` |
| accent / on-accent | `#22C55E` / `#0F172A` | `--accent` / `--on-accent` | `--vscode-button-background` / `--vscode-button-foreground` |
| info / warning / danger | `#60A5FA` / `#F59E0B` / `#EF4444` | `--info` / `--warning` / `--danger` | `--vscode-progressBar-background` / `--vscode-editorWarning-foreground` / `--vscode-errorForeground` |
| accent-soft / info-soft / warning-soft / danger-soft | `#14532D` / `#1E3A5F` / `#422006` / `#450A0A` | `--*-soft` | `color-mix` da cor com transparência |
| focus | `#60A5FA` | `--focus` (2px) | `--vscode-focusBorder` |

Espaçamento 4/8/12/16/24/32; raios 4 (controles), 6 (cartões), 8 (diálogos), 999 (pílulas). Componentes da página `00 Fundamentos & Componentes` reproduzidos na 0.4.0: Button (Primary, Secondary, Ghost, Danger), IconButton, Badge (ícone 12 + texto 11), Input e Select (com chevron), Checkbox, Toggle, Tab, NavItem, SkillChip, PhaseRow com drill-down, Toast, LocalBanner e o chip do repositório. Na 0.4.0 o texto do LocalBanner passou a ser "Teams simulado · avisos aparecem no canal de saída do VS Code", porque desde a 0.3 a extensão usa o Git e o Copilot de verdade.

Na 0.4.0 a sidebar segue a estrutura do Figma: cabeçalho "AI-DLC WORKBENCH" com o chip do repositório e dois IconButtons (abrir configuração no painel e configurações), abas **Demandas · Lifecycle · Artefatos · Agente** (as três últimas habilitam com uma demanda aberta) e o LocalBanner. Workflows, Catálogo, Marketplace e Configurações ficam só no painel, num trilho de 200px.

### 8.3 Telas (especificação para o Figma)

Larguras de referência: **sidebar 360px**, **painel 1280×800px**.

| # | Tela | Local | Conteúdo-chave | Regras |
|---|---|---|---|---|
| 01 | Boas-vindas (squad pendente) | Sidebar | Explica que a squad precisa ser cadastrada; abas visíveis porém bloqueadas (cadeado); CTA Cadastrar squad (abre o painel); passos do onboarding | RN-65 |
| 02 | Onboarding · 1 Squad | Painel | Stepper 1-2-3; nome da squad, repositório de artefatos, Harness, OKF, branch, canal Teams, simulação, workflow padrão; "Preencher com squad de exemplo"; navegação do painel bloqueada | RN-65..67 |
| 03 | Onboarding · 2 Equipe e papéis | Painel | Tabela de membros (nome, papel, GitHub, e-mail), papéis, seleção de "você", checklist ao vivo (ao menos 1 TL, você indicado), aviso de dados fictícios | RN-61, RN-66, RN-67 |
| 04 | Onboarding · 3 Revisar e concluir | Painel | Resumo dos passos com Editar, checklist de RN-66 com status, Concluir cadastro | RN-66, RN-67 |
| 05 | Repositório — sem conexão e remoto divergente | Sidebar (modal) | Selo "sem repositório" no cabeçalho; banner fixo com Conectar; diálogo com lista de verificações (pasta, git, identidade, branch, remoto ✗, estrutura); Clonar o repo da squad / Usar o remoto aberto e atualizar a squad / Cancelar; nota de credenciais. **0.4.0 (2.7):** sem "pasta aberta" nem "adotar"; o diálogo explica que a extensão guarda o próprio clone e oferece só "Clonar {repo}"; com o clone inválido, "Clonar de novo" | RN-79, RN-81, RN-84, RN-85, RN-92..94 · Figma ✓ (variante 2.7 pendente) |
| 06 | Repositório — validar e criar/reutilizar | Sidebar (modal) | Verificações ok; árvore da estrutura `.aidlc/`; "Levar as demandas desta máquina" marcado; Criar estrutura e conectar; nota de reutilização | RN-80, RN-81, RN-85 · Figma ✓ (0.4.0: primeira verificação vira "Clone da extensão", com o caminho) |
| 07 | Demandas | Sidebar | Busca, filtro por workflow/status, cards (ID, título, workflow@vN, estágio atual e suas fases, progresso, papéis responsáveis), botão Nova demanda, selo "Local · Simulado" | RN-40, RN-48 |
| 08 | Nova demanda | Sidebar | Título, seletor de workflow publicado (versão, nº de estágios e fases), prévia por estágio com fases paralelas marcadas, Criar | RN-40, RN-41 |
| 09 | Lifecycle (linear) | Sidebar | Cabeçalho da demanda, "Estágio 3 de 7", lista de fases com botão de drill-down em cada uma; fase atual executando com anel e %, expandida mostrando agente e skills com seus anéis; Cancelar execução; handoff; banner de nova versão | RN-42..48, RN-51, RN-55..57 |
| 10 | Lifecycle (estágio paralelo) | Sidebar | Estágio atual com 2 fases executando ao mesmo tempo, cada uma com seu anel e %; drill-down de uma aberto (agente + skills); fases concluídas expansíveis com 100%; aviso de fechamento do estágio | RN-41, RN-44..46, RN-55..57 |
| 11 | Discovery conversacional (fase) | Sidebar | Fase Discovery expandida com bloco "Conversa com o PO" (progresso x de y, mín.), última pergunta e resposta; Conversar no chat @aidlc / Questionário / Gerar história | RN-73, RN-74 · Figma ✓ |
| 12 | Questionário do discovery | Sidebar | Perguntas do roteiro com campo de resposta e autor/horário; progresso; Concluir conversa / Salvar respostas / Voltar | RN-73 · Figma ✓ |
| 13 | Agente da fase | Sidebar | Agente e skills da versão fixada, entradas obrigatórias e seu status, aviso de simulação, Gerar artefato de teste | RN-42, RN-43 |
| 14 | Revisão do artefato | Sidebar | Artefato draft, proveniência (agente, skills, versão), histórico de versões, Abrir no editor, Aprovar / Rejeitar com nota | RN-44, RN-45, RN-49 |
| 15 | Fase em revisão com trava | Sidebar | Arquivo e versão do artefato; linha de trava de outra pessoa (decisões bloqueadas) e variante "sua trava" (Publicar edição / Abrir / Liberar); Devolver nas fases concluídas; nota do sync de 60 s | RN-70, RN-75..77, RN-82 · Figma ✓ |
| 16 | Artefato — versões, trava e conflito | Sidebar | Origem (Copilot/simulado/editor); trava própria; cartão de conflito com Abrir diff / Descartar; lista de versões com Substituída/Devolvida; prévia; Aprovar/Reprovar | RN-75..78 · Figma ✓ |
| 17 | Devolver fase | Sidebar (modal) | Texto do que acontece; aviso das fases que voltam a bloqueadas; motivo obrigatório; Devolver fase (destrutivo) / Cancelar; badges Devolvida, Substituída, Travada | RN-70..72 · Figma ✓ |
| 18 | Migrar demanda | Sidebar (modal) | Contexto (versão atual, migração opcional) → resumo do que muda (Nova / Alterada / Movida) → garantia "nada que você já fez se perde" → workflow agrupado por estágio, com o estado de cada fase em destaque menor → regra de bloqueio → Manter na v1 / Migrar | RN-50..53 |
| 19 | Chat do Copilot `@aidlc` | Chat do VS Code | `/discovery` com uma pergunta por vez e registro em `conversas/`; botões de acompanhamento; lista de comandos; estado sem repositório | RN-73, RN-85 · Figma ✓ |
| 20 | Workflows | Painel | Tabela: nome, versão publicada, rascunho, nº fases, demandas ativas, padrão; ações Criar, Duplicar (workflow derivado), Editar, Arquivar | RN-10, RN-24, RN-34 |
| 21 | Editor de workflow | Painel | Coluna esquerda: estágios ordenáveis com suas fases (adicionar estágio, adicionar fase ao estágio, mover fase entre estágios); centro: propriedades da fase selecionada (nome, chave, papéis, agente, skills, entradas, artefato, opcional, orientação); direita: painel de validação ao vivo | RN-12..24 |
| 22 | Editor de workflow — conversa com o PO | Painel | Na fase: Agente; toggle "Conversa com o PO antes de executar"; roteiro (uma pergunta por linha); limites; diff "roteiro alterado" | RN-73, RN-74 · Figma pendente |
| 23 | Seletor de agente e skills | Painel (drawer) | Busca, filtro por origem/tags, cards de agente; ao escolher, lista de skills compatíveis com checkbox e ordenação | RN-02, RN-05, RN-15 |
| 24 | Validar e publicar | Painel (modal) | Erros/avisos com link para o campo, diff vs. versão anterior, changelog, escolha do TL responsável, Publicar vN+1 | RN-30..35 |
| 25 | Catálogo | Painel | Abas Agentes / Skills, origem (builtin/local/marketplace), versão, uso, status, "Atualização disponível"; ações Criar agente/skill, Buscar no marketplace, Duplicar como local | RN-01..09 |
| 26 | Marketplace | Painel | Busca, filtros (tipo, tag, verificado), resultados com publicador e "Instalado"; drawer de detalhe com changelog, compatibilidade, skills recomendadas e Instalar; selo SIMULADO | RN-07..09 |
| 27 | Criar agente local | Painel | Formulário: chave, nome, descrição, versão 0.1.0, papéis sugeridos, tags de skills compatíveis, prévia das skills compatíveis; aviso "somente metadados" | RN-01, RN-02, RN-06 |
| 28 | Configurações e equipe | Painel | Edição da squad já cadastrada: workspace (nome, repos, branch, canal, simulação, workflow padrão), papéis, membros, você, Testar Teams, Restaurar exemplo (volta ao onboarding) | RN-60..64, RN-68, RN-69 |
| 29 | Configurações — Repositório Git | Painel | Repo e branch da squad; situação (pasta, identidade, último sync, commits pendentes); Sincronizar agora / Verificar novamente / Trocar repositório; nota de credenciais | RN-79..83 · Figma pendente **0.4.0 (2.7):** linha "Clone da extensão" no lugar de "Pasta"; Clonar repositório da squad / Clonar de novo; bloco "Ver os artefatos fora da barra lateral" com Adicionar artefatos ao workspace / Abrir numa nova janela (RN-92..95) |

Numeração anterior (até a 2.5), para quem tiver links ou anotações antigas: 00→01, 00a→02, 00b→03, 00c→04, 14→05, 14b→06, 01→07, 02→08, 03→09, 03b→10, 15→11, 15b→12, 05→13, 04→14, 16→15, 18→16, 17→17, 13→18, 19→19, 07→20, 08→21, 08b→22, 09→23, 10→24, 11→25, 11b→26, 11c→27, 12→28, 12b→29. A antiga 06 (Inbox) foi removida pela D-10.

Estados obrigatórios por tela: vazio, erro, carregando (apenas se houver espera real do host), somente leitura (itens builtin), e foco de teclado.

**Estados de permissão por papel (2.6, RN-86..91), pendentes no Figma**, já implementados na 0.4.0:
- 07 Demandas: selo **Sua vez** no card quando o membro atual pode executar ou revisar uma fase do estágio atual.
- 09/10 Lifecycle: linha "Sua vez: executar (TL)" em verde ou "Vez do PO · Ana" com cadeado, abaixo de cada fase pronta ou em revisão; botões sem permissão desabilitados com o motivo; "Revisar artefato" vira "Ver artefato" para quem não aprova.
- 11/12 Discovery: para quem não é o executor, nota "você pode acompanhar a conversa, mas não responder"; campos e botões ocultos ou desabilitados.
- 14 Revisão do artefato: para quem não é o aprovador, nota com o motivo e quem decide, no lugar de Aprovar/Rejeitar.
- 19 Chat: `/discovery` e `/editar` respondem com o motivo quando o papel não permite.

---

## 9. Arquitetura (atualização)

```mermaid
flowchart LR
  U[Usuário] --> W[Webview: sidebar + painel]
  W <-->|postMessage + requestId| H[Extension Host]
  H --> Q[Fila de mutações]
  Q --> C[Core]
  subgraph Core [Core sem vscode/DOM]
    WF[workflow: rascunho, validação, publicação, diff]
    CT[catalog: agentes, skills, compatibilidade]
    LC[lifecycle: transições guiadas pela versão fixada]
    MG[migration]
    AS[agent simulator: progresso por passo + templates locais]
    NT[teams notifier: segundo plano]
  end
  C --> S[StateStore: globalState + schemaVersion + migração v1→v2]
  H --> E[Editor nativo: Markdown não salvo]
```

- Módulos do core: `catalog.js`, `workflow.js` (validate/diff/publish), `lifecycle.js`, `collab.js` (devolver, travas, versões editadas, conversa), `permissions.js` (2.6: papel executor/aprovador, `FORBIDDEN` e o resumo `permissions` para a interface), `migration.js`, `simulator.js`, `workspace.js`, `fixture.js`, `viewmodel.js`, além de `engine.js` (fila, Git) e `git/repo.js` fora do core.
- O despachante (`actions.js`) chama a verificação de papel antes de qualquer ação de fase; assim sidebar, chat e editor seguem a mesma regra sem duplicar código.
- Validação de workflow é uma função pura `validateWorkflow(draft, catalog, workspace) → { errors[], warnings[] }`, usada tanto no editor (feedback ao vivo via host) quanto na publicação.
- Migração de estado v1 → v2: as 7 fases fixas viram `AI-DLC Padrão v1`; demandas existentes são fixadas nela; `stage` vira status por fase; artefatos ganham proveniência `agent: 'legacy-simulator'`.
- Futuro: `CatalogProvider` (Harness/OKF em Git) e `WorkflowRepository` (`.aidlc/workflows/<key>/v<N>.yaml`) substituem a persistência local sem mudar as regras.

---

## 10. Backlog revisado

| Tarefa | Entrega | Depende de | Aceite |
|---|---|---|---|
| D01 | Este documento revisado e aprovado | — | Regras RN-xx aceitas ou ajustadas |
| D02 | Figma: fluxos + 29 telas + componentes | D01 | Telas cobrem todas as regras e estados |
| T01 | Scaffold, manifesto, contratos v2, fixture | D01, D02 | F5 abre extensão vazia |
| T02 | Core: catálogo, marketplace simulado e validação de workflow com estágios | T01 | Testes de RN-01..24 |
| T02b | Core: cadastro da squad e bloqueio `SETUP_REQUIRED` | T01 | Testes de RN-65..69; nenhuma ação passa com a squad pendente |
| T03 | Core: publicação (TL responsável), diff, versão fixada | T02 | Testes de RN-30..35, RN-50 |
| T04 | Core: lifecycle por estágios (paralelo) | T03 | Testes de RN-40..49, incluindo rejeição isolada e fechamento de estágio |
| T05 | Core: migração de demanda e de schema v1→v2 | T04 | Testes de RN-51..54 e dados v1 |
| T06 | StateStore, fila, protocolo com requestId | T01 | Falha não confirma alteração; STALE_STATE |
| T07 | Shell: sidebar, painel, CSP, design base, onboarding | T01, T02b | Temas, sidebar estreita, tudo bloqueado até concluir o cadastro |
| T08 | UI sidebar: Demandas, Lifecycle com drill-down e progresso, Artefato, Agente | T04, T06, T07 | Roteiro de demo da execução |
| T08b | Notificador Teams em segundo plano (simulado: canal de saída) | T04 | Cada handoff/aprovação gera uma linha no canal de saída; nenhuma tela de mensagens |
| T09 | UI painel: Workflows, Editor, Seletor, Publicar | T03, T06, T07 | Criar workflow, publicar v2, nova demanda usa v2 |
| T10 | UI painel: Catálogo, Marketplace, Criar item, Configurações, Migrar | T05, T09 | Roteiro de demo da configuração |
| T11 | Testes integrados, acessibilidade, segurança | T08–T10 | Checklist executado ou lacunas registradas |
| T12 | VSIX, README, evidências | T11 | VSIX instalável · Feito para a 0.4.0 (13/12/2026): `npm run package` gera `dist/aidlc-workbench-figma-0.4.0.vsix` sem dependências; instalação conferida numa pasta de extensões isolada |
| T13 | PoC 0.4.0: interface fiel ao Figma (tokens, fontes empacotadas, ícones Lucide, componentes, abas da sidebar) em pasta separada, sem alterar a 0.3.1 | D02 | Feito (13/12/2026): telas conferidas na prévia; IDs `aidlcFig.*` |
| T14 | Permissão por papel da fase (RN-86..91) no core, sidebar, chat e editor | T13 | Feito (13/12/2026): 14 testes, incluindo dois clones Git com PO e TL |
| T15 | Clone gerenciado do repositório da squad (RN-92..95): pasta aberta livre, clone pelo `git` direto com login do VS Code só se faltar credencial, Git sem prompt, recuperação com edições guardadas, artefatos no workspace sob demanda | T14 | Feito (13/12/2026): 15 testes, incluindo clone, conflito com recuperação e clone danificado. Correção no mesmo dia: a API de clone do VS Code podia não responder, e o clone nunca era salvo; agora o `git` direto vem primeiro e há o canal "AI-DLC · Git" |
| D03 | Figma: estados de permissão (Sua vez / Vez do papel / controles desabilitados) nas telas 07, 09–12, 14 e 19 | T14 | Plugin pronto em `figma-plugin/` (componentes, telas P1–P6, fluxo 7.7); falta rodar no Figma e conferir |
| IJ1 | PoC do plugin IntelliJ (`aidlc-workbench-intellij/`): mesma lógica da v2 num processo Node, telas no JCEF | T15 | Em andamento (14/12/2026): plugin compila contra o IntelliJ 2026.1 instalado, sem Gradle nem downloads; 4 testes do processo Node; no IntelliJ isolado, o plugin carregou, achou o Node e ativou a extensão v2. Falta validar as telas e o fluxo de edição com trava no uso real |

## 11. Roteiro de demo (v2)

0. Primeira execução: sidebar e painel bloqueados → tentar abrir Workflows (bloqueado) → onboarding → "Preencher com squad de exemplo" → remover o TL e ver Concluir desabilitado → recolocar o TL → indicar você → Concluir → funcionalidades liberadas.
1. Abrir `PIX-123` (AI-DLC Padrão v1, linear) → executar Solution Design → abrir o drill-down e acompanhar agente e skills de 0 a 100% → rejeitar → reexecutar → aprovar.
2. Abrir **Workflows** → editar `AI-DLC Padrão` → criar estágio "Validação" com Quality e uma fase nova opcional "Security Review" (TL) em paralelo → em Quality ajustar skills → validar → ver diff → escolher TL responsável → publicar **v2**.
3. Criar demanda `PIX-200` → confirmar que usa v2: 7 estágios, 8 fases.
4. Levar `PIX-200` até Validação → executar Quality e Security Review em qualquer ordem → rejeitar só Security Review (Quality não muda) → aprovar Quality → estágio continua aberto → pular Security Review com justificativa → Delivery liberado com handoff.
5. Voltar a `PIX-123` → banner "v2 disponível" → pré-visualizar migração → confirmar → Security Review aparece no estágio Validação, futuro; a fase atual continua Solution Design.
6. Catálogo → Buscar no marketplace → instalar "Privacy Reviewer" com a skill recomendada `checklist-lgpd` → criar skill local `checklist-pix` → usar ambos num novo rascunho → tentar escolher skill incompatível (bloqueado) → tentar instalar item com `key` já existente (CONFLICT).
7. Duplicar `AI-DLC Padrão` como workflow derivado para um caso especial (em vez de trocar agente na demanda).
8. Em Configurações e equipe, tentar remover o único TL (recusado, RN-68).
9. Reiniciar IDE → verificar persistência → abrir o canal de saída "AI-DLC · Teams (simulado)" e conferir as mensagens de handoff (não há Inbox na extensão).
10. (0.4.0) Permissão por papel: como Bruno (TL), abrir `PIX-200` → "Sua vez" em Quality (revisar) e Security Review (executar); "Devolver" desabilitado no Solution Design (aprovador PO). Trocar "quem é você" para Carla (Dev) → "Vez do TL · Bruno" e, no artefato de Quality, a nota de quem decide. Com duas janelas (Ana PO e Bruno TL): Ana edita o Discovery com trava; Bruno não consegue editar (`FORBIDDEN`) nem aprovar enquanto ela edita (`CONFLICT`); Ana publica; Bruno aprova.
11. (0.4.0) Clone gerenciado: abrir o VS Code em **qualquer pasta** (ex.: o repositório do código) → concluir o cadastro com o repositório de artefatos (owner/repo ou URL; na demo, o caminho de `demo/remoto.git`) → "Clonar" → a extensão conecta sem trocar a pasta → Configurações → Repositório → "Adicionar artefatos ao workspace" e pedir ao Copilot Agent uma alteração num artefato (a trava é pega ao editar).

## 12. Decisões (12/12/2026; D-16 a D-18 em 13/12/2026; D-19 e D-20 em 14/12/2026)

| # | Questão | Decisão | Impacto no plano |
|---|---|---|---|
| D-01 | Fases em paralelo entram na PoC? | **Sim, modeladas como estágios.** O workflow é uma sequência de estágios; cada estágio tem 1–4 fases em paralelo; o próximo estágio libera quando todas foram aprovadas ou puladas. Grafo de dependências livre fica fora. | `Stage` no contrato; RN-12, RN-16..18, RN-21, RN-22, RN-41, RN-44, RN-46..48, RN-52, RN-53; telas 08, 09, 10, 18, 21 |
| D-02 | Rejeição numa fase paralela afeta as irmãs? | **Não.** Só a fase rejeitada volta a `ready`. | RN-45 |
| D-03 | Mais de uma aprovação por fase? | **Não na PoC** (`minApprovals = 1`). Múltiplas aprovações entram com revisões de PR no GitHub. | RN-44 |
| D-04 | Ajuste de agente/skills por demanda? | **Não.** Casos especiais usam workflow derivado (Duplicar). | RN-24; tela 20 |
| D-05 | O que significa a ordem das skills? | **Lista de capacidades**; ordem = prioridade sugerida, exibida na proveniência. Orquestração é do runtime real (Harness). | RN-23; glossário |
| D-06 | Quem edita e publica workflows? | **Qualquer membro edita rascunhos; somente TL publica/arquiva.** Na PoC, escolha de um membro TL como responsável; no produto final, PR com aprovação obrigatória de TL. | RN-35; `publishedBy`; tela 24 |
| D-07 | Como é o primeiro uso? | **Cadastro da squad obrigatório.** Nada é liberado (nem leitura de demandas) até concluir o onboarding; o host bloqueia com `SETUP_REQUIRED`. | RN-65..69; telas 01–04, 28 |
| D-08 | De onde vêm agentes e skills? | **Criados localmente ou instalados do marketplace.** Na PoC o marketplace é uma lista local fictícia, sem rede; publicar no marketplace fica fora. | RN-03, RN-06..09; telas 23, 25, 26, 27 |
| D-09 | Mostrar execução em andamento? | **Sim.** Cada fase tem drill-down com agente e skills; fase, agente e skills mostram anel de progresso com porcentagem (simulado na PoC). Substitui a regra anterior de não exibir "executando". | `running`, `PhaseRun`; RN-42, RN-55..57; telas 09, 10 |
| D-10 | Existe Inbox na extensão? | **Não.** Mensagens aos colaboradores vão pelo Teams em segundo plano; na PoC, simuladas no canal de saída. | RN-62; a antiga tela de Inbox foi removida (sem número na sequência atual) |
| D-11 | Onde fica o repositório de trabalho? | **Na pasta aberta no VS Code** (clone do repositório da squad). Sem clone, a extensão oferece abrir pasta ou clonar. **Substituída na 0.4.0 pela D-18.** | RN-81; selo do repositório; Configurações → Repositório |
| D-12 | Como volta um passo do workflow? | **Volta o estágio inteiro**: a fase devolvida reabre como pronta, os estágios posteriores voltam a bloqueados, artefatos ficam como substituídos, motivo obrigatório. | RN-70..72 |
| D-13 | Como é o Discovery conversacional? | **Chat do Copilot (`@aidlc`) com roteiro configurável**; sem Copilot, questionário na sidebar. | RN-73, RN-74 |
| D-14 | Como evitar sobrescrever artefatos? | **Trava de 2 h + checagem de versão base ao salvar**, com diff em caso de conflito. | RN-75..78 |
| D-15 | O estado pode ficar só local depois do cadastro? | **Não.** Toda ação compartilhada exige repositório conectado; remoto divergente é erro com clonar/adotar; demandas locais vão para o repositório ao conectar. | RN-83..85; telas 05, 06, 19 |
| D-16 | A extensão segue o tema do VS Code ou o design do Figma? | **As duas, em PoCs separadas.** A 0.3.1 continua com `--vscode-*`; a 0.4.0 segue estritamente o Figma (paleta Dark fixa, IBM Plex Sans e JetBrains Mono empacotadas, ícones Lucide, componentes e abas da sidebar). A escolha para a versão final fica em aberto. | Seção 8; T13 |
| D-17 | Papéis da fase são só rótulos? | **Não: viram permissão.** Executor executa, edita e conversa; aprovador aprova, rejeita e devolve; pular é de ambos; papel sem ninguém libera para todos. A trava continua por cima. | RN-86..91; seções 5.8, 6, 7.7; T14, D03 |
| D-18 | O dev precisa abrir no VS Code a pasta do repositório de artefatos? | **Não.** O vínculo com o repositório da squad (cadastro) basta: a extensão mantém o próprio clone, e o dev abre o repositório do código. Contornos: Copilot Agent e explorador via "Adicionar artefatos ao workspace"; recuperação que guarda edições antes de voltar ao remoto; clone pelo `git` direto (login do VS Code só se faltar credencial) e Git sem prompt depois. Fora de escopo por ora: mais de uma squad por máquina e ligar a demanda ao repositório/branch do código. | RN-92..95; telas 05, 06, 29; fluxo 7.6; T15 |
| D-19 | Agentes e skills são só metadados e a execução é simulada? | **Não (14/12/2026).** Agentes e skills têm instruções reais (prompt, até 100.000 caracteres) e a fase roda de verdade no modelo do Copilot da máquina: agente e depois cada skill, encadeados. Falha é explícita; o template só fica para o modo simulado (configuração). Substitui a parte de RN-06 que proibia prompt e a simulação de RN-57 quando o pipeline está ligado. | RN-06, RN-96..99 |
| D-20 | Como tornar a saída das fases modular? | **Tipos de artefato no catálogo (14/12/2026).** A fase aponta para um tipo (seções); as skills declaram as seções que escrevem e só reescrevem essas; as obrigatórias são validadas no fim, com uma rodada de correção. Próximos passos possíveis: contratos de entrada por tipo, várias saídas por fase e um arquivo `.md` por item do catálogo no repositório. | RN-100..104 |
| D-IJ1 | Como levar a v2 ao IntelliJ sem duplicar a lógica? | **Rodar o mesmo `src/extension.js` num processo Node, com uma camada que imita a API do VS Code** e repassa ao plugin Java (janelas, editor, diff, avisos). Regras, Git e telas ficam numa só fonte. Custos: exige Node na máquina do dev; o chat `@aidlc` e o modelo do Copilot não existem para plugins do IntelliJ (o discovery fica no questionário e a geração usa o template). No produto final, portar o núcleo para Kotlin usando os testes como especificação. | IJ1 |

### Questões que continuam em aberto

1. Estágios com mais de 4 fases paralelas são necessários? (limite atual de RN-12)
2. Ao migrar, uma fase que muda de estágio mas continua futura deve gerar aviso explícito para o usuário? (proposta: sim, como "movida")
3. No produto final, qual é a fonte do marketplace (repositório Git da empresa, Harness, registro público) e quem aprova itens novos?
4. Publicar agentes e skills criados localmente no marketplace entra em alguma fase futura?
5. Cada ação vira um commit direto na branch configurada. No produto final, decisões (aprovar, publicar workflow) devem passar por PR com revisão obrigatória?
6. A trava deve poder ser "tomada" por um TL quando quem a pegou está ausente, antes das 2 h?
7. Quantas respostas mínimas a conversa de Discovery deve exigir, e quem pode responder além do PO? (Na 2.6, só o papel executor da fase conduz a conversa.)
8. Ausências: quem tem o papel pode **delegar** a fase a outra pessoa, ou um TL pode **assumir** com justificativa registrada?
9. No produto final, de onde vem o papel da pessoa: login GitHub/SSO, times do GitHub, ou o cadastro da squad conferido por PR?
10. A versão final segue o tema do VS Code (claro, escuro, alto contraste) ou o design fixo do Figma? Se for o Figma, os modos Light e alto contraste precisam ser criados no Figma.
