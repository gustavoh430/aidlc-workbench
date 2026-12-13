# AI-DLC Workbench v2 (PoC)

Extensão do VS Code para experimentar o workflow configurável do AI-DLC: estágios com fases em paralelo, agentes e skills, execução com progresso, aprovações, versões publicadas e migração de demandas. Na 0.3, a equipe colabora pelo **repositório Git** e o Discovery é uma **conversa com o PO no chat `@aidlc` do Copilot**.

Implementa o planejamento `AI-DLC_Workbench_v2_Planejamento.md` (v2.4), mesmo com o refinamento ainda em andamento.

**O que usa rede ou serviços:** o `git` instalado (commit, push, pull e `ls-remote` no remoto da pasta aberta), com as credenciais que você já configurou, e o modelo do Copilot (`vscode.lm`) quando disponível. A extensão nunca pede nem guarda senha ou token. O Teams continua simulado no canal de saída, e os dados de exemplo são fictícios.

## Como rodar

Requisitos: VS Code 1.90 ou superior, Git, e Node 18 ou superior (só para os testes). GitHub Copilot é opcional: sem ele, o Discovery usa o questionário e os artefatos usam o template. Não há dependências npm.

- **Pelo VS Code:** abra esta pasta e pressione F5 ("Executar AI-DLC Workbench v2"). Uma janela *Extension Development Host* abre com o ícone **AI-DLC v2** na barra lateral.
- **Pelo terminal**, abrindo a pasta do clone do repositório da squad:
  ```bash
  code --extensionDevelopmentPath="$(pwd)" /caminho/do/clone
  ```
- **Ambiente de demonstração com duas pessoas.** A pasta `../demo/` tem um remoto local (`remoto.git`) e dois clones, `squad-pix-bruno` e `squad-pix-ana`, cada um com a sua identidade Git fictícia. Abra cada clone numa janela:
  ```bash
  code --new-window --extensionDevelopmentPath="$(pwd)" ../demo/squad-pix-bruno
  ```
  ```bash
  code --new-window --extensionDevelopmentPath="$(pwd)" ../demo/squad-pix-ana
  ```
  As duas janelas compartilham o mesmo `globalState`, então "quem é você" é o mesmo nas duas. Para simular duas pessoas de verdade, use um perfil diferente na segunda janela (`--profile Ana`).
- **Testes do núcleo** (RN-xx):
  ```bash
  npm test
  ```
- **Prévia das telas no navegador** (sem VS Code; estado em memória; sem chat):
  ```bash
  npm run preview
  ```
  Depois abra http://localhost:5179. Para a prévia usar um clone de verdade, defina `AIDLC_REPO`:
  ```bash
  AIDLC_REPO=../demo/squad-pix-bruno PORT=5180 npm run preview
  ```

Os IDs são próprios (`aidlcV2.*`), então a extensão não conflita com a PoC v1 (`aidlc-local.aidlc-workbench-poc`).

## Roteiro rápido

1. **Primeiro uso.** Clique no ícone AI-DLC v2: a sidebar mostra as boas-vindas e o painel abre no cadastro da squad.
   - "Preencher com squad de exemplo" carrega dados fictícios.
   - Revise e clique em **Concluir cadastro**.
2. **Sidebar → PIX-123 → Solution Design → Executar.**
   - O drill-down abre sozinho, com o agente e as skills de 0 a 100%.
   - Revise o artefato e aprove ou rejeite com nota.
3. **PIX-200.** Execute Security Review enquanto Quality está em revisão. Rejeite só uma das fases e pule a opcional.
4. **Painel → Workflows → Editar AI-DLC Padrão.**
   - Mude estágios, fases, agente e skills; a validação é ao vivo.
   - Clique em **Validar e publicar**: o diálogo mostra o diff, pede changelog e um TL responsável.
5. **PIX-123 → banner "v3 disponível" → Ver o que muda → Migrar.**
6. **Catálogo e Marketplace.**
   - Instale o Privacy Reviewer com as skills recomendadas.
   - Tente instalar o Threat Modeler para ver o CONFLICT.
   - Crie uma skill local e atualize o Threat Modeler para 1.1.0.
7. **Configurações.** Tente remover o único TL (recusado). Use **Testar Teams** e veja o canal de saída **AI-DLC · Teams (simulado)**.
8. **Comandos** (Cmd+Shift+P → "AI-DLC v2"):
   - Restaurar exemplo volta ao primeiro uso.
   - Exportar estado bruto abre o JSON num documento não salvo.

## Colaboração pelo Git, chat e travas (0.3)

1. **Conectar o repositório.** Logo depois do cadastro da squad (e ao abrir o VS Code, enquanto não estiver conectado) a extensão pede a conexão. Sem o repositório conectado, nenhuma ação que muda demandas, artefatos, conversas ou workflows é aceita; só a configuração da squad. A validação confere a pasta, o Git, a identidade, o remoto e se a pasta é o repositório cadastrado na squad.
   - Pasta diferente do cadastrado: **Clonar <repositório da squad>** (usa o Git e o login do próprio VS Code) ou **Usar a pasta aberta e atualizar a squad**.
   - Sem `.aidlc/`: cria a estrutura com commit e push, levando por padrão as demandas que já estão nesta máquina, com artefatos e histórico.
   - Com `.aidlc/`: reutiliza; os dados do repositório substituem os locais.
   - Pastas que já têm a estrutura conectam sozinhas ao abrir o VS Code.
   - O selo no topo (e na barra de status) mostra a última sincronização. A cada 60s a extensão busca o remoto e atualiza as demandas.
2. **Discovery com o PO.**
   - Clique em **Conversar no chat @aidlc**, ou escreva no chat `@aidlc /discovery PIX-1`. O agente faz uma pergunta por vez; responda ali mesmo; escreva **concluir** quando o roteiro estiver coberto.
   - Sem Copilot: use **Questionário** na sidebar.
   - Depois, **Gerar história**. Com Copilot, o modelo escreve a história a partir da conversa; sem Copilot, sai o template com a conversa anexada.
3. **Editar artefatos.**
   - Abra o arquivo em `.aidlc/demands/<ID>/artefatos/`: pelo botão **Editar**, por `@aidlc /abrir PIX-1`, ou pelo explorador. Ao digitar, você pega a trava (2h).
   - Ctrl+S publica a nova versão para revisão e libera a trava. Os botões **Publicar nova versão** e **Liberar trava** também ficam no título do editor.
   - `@aidlc /editar PIX-1 inclua o limite por horário` pede a alteração ao Copilot; você revisa e salva.
   - Se outra pessoa publicou antes, nada é sobrescrito: abre um diff com a sua edição para mesclar.
4. **Devolver.** Em uma fase aprovada ou pulada, clique em **Devolver**, com motivo.
   - O estágio dela volta a ser o atual e os posteriores voltam a bloqueados.
   - Os artefatos ficam no histórico como substituídos.
   - No Discovery, a conversa reabre para o PO complementar.

## Estrutura

```
src/
  extension.js      host do VS Code: webviews, comandos, travas no editor, status bar, canal Teams simulado
  engine.js         autoridade do estado: fila, revisão (STALE_STATE), Git (pull/commit/push, 60 s, conflitos), simulador
  chat.js           participante @aidlc: /discovery, /status, /abrir, /editar
  copilot.js        geração de artefatos com vscode.lm
  git/repo.js       validação do repositório, estrutura .aidlc/, leitura e gravação, comandos git
  core/             regras puras, sem vscode ou DOM
    actions.js      despachante do protocolo (seção 6) e bloqueio SETUP_REQUIRED
    workflow.js     validação RN-12..24, diff, rascunho e publicação
    lifecycle.js    execução, aprovação, rejeição, pulo e fechamento de estágio
    collab.js       devolver fase, travas, novas versões editadas e conversa de discovery (RN-70..77)
    migration.js    pré-visualização e migração RN-51..53
    catalog.js      catálogo e marketplace simulado RN-01..09
    workspace.js    onboarding e configurações RN-60..69
    simulator.js    progresso por passo RN-56..57
    fixture.js      dados fictícios (seção 4.2)
    viewmodel.js    dados derivados enviados às webviews
media/              webviews (DOM + textContent, CSP estrita com nonce, tokens --vscode-*)
test/               node:test (core.test.js; git.test.js usa um remoto local e dois clones)
dev/                servidor de prévia
```

## Lacunas conhecidas

- Migração de estado v1 → v2 (RN-69): um estado de outra versão é tratado como inválido e o usuário escolhe entre restaurar o exemplo e exportar o estado bruto.
- Arrastar e soltar existe só para mover fases entre estágios. Reordenar estágios e fases é feito por botões, que atendem WCAG 2.5.7.
- O template do artefato não é editável na tela; usa o template padrão.
- O pacote VSIX ainda não foi gerado (tarefa T12).
- Cada ação vira um commit direto na branch atual; não há PR nem revisão de código das decisões.
- Estado salvo pela 0.2 é atualizado na inicialização (travas e conversa no Discovery), mas um repositório criado a partir dele leva os seus dados locais. Para começar limpo, use **Restaurar exemplo** antes de conectar.
- Duas janelas do mesmo perfil do VS Code compartilham "quem é você". Para testar travas entre pessoas, use outro perfil ou outra máquina.
- O chat `@aidlc` e a geração pelo Copilot só foram testados com um vscode simulado e sem modelo. A conversa com o modelo real ainda precisa ser validada no VS Code.
