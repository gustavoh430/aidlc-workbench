# AI-DLC Workbench v2 · design Figma (PoC 0.5.0)

Extensão do VS Code para experimentar o workflow configurável do AI-DLC:
- estágios com fases em paralelo, agentes e skills com instruções reais;
- execução **real** da fase no modelo do Copilot da máquina (agente e depois cada skill), com progresso, aprovações, versões publicadas e migração de demandas;
- colaboração pelo **repositório Git** da squad;
- Discovery como **conversa com o PO** no chat `@aidlc` do Copilot.

A v2 parte da 0.3.1 (pasta `../aidlc-workbench/`, que não foi alterada). A 0.4.0 trouxe as mudanças 1 a 3; a 0.5.0, as mudanças 4 e 5:

1. **Interface fiel ao Figma.** Segue estritamente o design system do arquivo "AI-DLC Workbench v2 — Telas" (página `00 Fundamentos & Componentes`).
2. **Permissão por papel.** O papel executor e o papel aprovador de cada fase passam a definir quem pode agir nela.
3. **Clone gerenciado.** O vínculo com o repositório da squad basta: a extensão mantém o próprio clone, e o dev abre no VS Code o repositório que quiser, normalmente o do código.
4. **Agentes, skills e pipeline reais (planejamento 2.8).** Agentes e skills têm **instruções** (o prompt, até 100.000 caracteres; a descrição virou um resumo de até 2.000). Executar uma fase roda um pipeline no modelo do Copilot: o agente escreve o artefato e cada skill, na ordem do workflow, revisa o rascunho. Se falhar, a fase volta a pronta e o motivo aparece; não há mais queda silenciosa para o template.

5. **Tipos de artefato (planejamento 2.9).** A saída de cada fase segue um tipo do catálogo, com seções ordenadas. As skills declaram quais seções escrevem e só reescrevem essas; no fim, as seções obrigatórias são conferidas, com uma rodada de correção se faltar alguma.

Implementa o planejamento `../AI-DLC_Workbench_v2_Planejamento.md` (versão 2.9). As regras citadas como RN-xx estão lá.

**O que usa rede ou serviços:**
- O `git` instalado (commit, push, pull e `ls-remote` no remoto da pasta aberta), com as credenciais que você já configurou.
- O modelo do GitHub Copilot da máquina (`vscode.lm`), para executar as fases e conversar no Discovery. Na primeira execução o VS Code pede permissão para a extensão usar o Copilot.

A extensão nunca pede nem guarda senha ou token. O Teams continua simulado no canal de saída e os dados de exemplo são fictícios.

## O que muda em relação à 0.3.1

| Tema | 0.3.1 | 0.4.0 |
|---|---|---|
| Cores | Tema do VS Code (`--vscode-*`) | Tokens do Figma, modo Dark, fixos (bg `#0F172A`, surface `#1B2336`, muted `#272F42`, accent `#22C55E` …) |
| Fontes | Fonte do VS Code | IBM Plex Sans (400/500/600) e JetBrains Mono (400/500) empacotadas em `media/fonts` (woff2, subconjunto latino, licença SIL OFL 1.1 junto) |
| Ícones | Ícones próprios | Lucide 24px, traço 2 |
| Componentes | Estilo próprio | Button (Primary, Secondary, Ghost, Danger), IconButton, Badge com ícone + texto, Input/Select, Checkbox, Toggle, Tab, NavItem, PhaseRow com drill-down, Toast, LocalBanner, chip do repositório |
| Sidebar | Abas Demandas · Workflows · Catálogo · Config. | Abas do Figma: **Demandas · Lifecycle · Artefatos · Agente**. Workflows e Configurações abrem no painel pelos botões do cabeçalho |
| Painel | Navegação lateral própria | Trilho de 200px do Figma: Workflows, Catálogo, Marketplace, Configurações e equipe |
| Papéis da fase | Só rótulo e aviso | **Permissão**: executor executa, edita e conversa; aprovador aprova, rejeita e devolve (RN-86..91) |
| Repositório da squad | Precisa ser a pasta aberta no VS Code | Clone da própria extensão; a pasta aberta é livre (RN-92..95) |
| IDs | `aidlcV2.*`, pacote `aidlc-workbench-v2` | `aidlcFig.*`, pacote `aidlc-workbench-figma`: instala ao lado da 0.3.1 |

O chat continua se chamando `@aidlc`. Com as duas versões instaladas, ative uma de cada vez.

## Como rodar

Requisitos:
- VS Code 1.90 ou superior;
- Git;
- Node 18 ou superior, só para os testes e a prévia.

O GitHub Copilot é necessário para executar fases de verdade. Sem ele, desligue a configuração `aidlcFig.copilotGeneration`: as fases voltam ao progresso simulado com template, e o Discovery usa o questionário. Não há dependências npm.

**Executar uma fase com o Copilot:**
- O pipeline é: agente (escreve o artefato) → cada skill, na ordem do workflow (revisa o rascunho). Cada passo é uma chamada ao modelo; o drill-down da fase mostra o progresso de cada um.
- O que vai no prompt: as instruções do agente e da skill, a demanda, a orientação da fase, a conversa com o PO e os artefatos de entrada aprovados.
- Modelo: o "modelo preferido" do agente; senão a configuração `aidlcFig.model` (ex.: `gpt-4.1`); senão o primeiro modelo do Copilot.
- Cada passo aparece no canal de saída **AI-DLC · Execução**; o artefato guarda o modelo e os passos na proveniência.
- Edite as instruções em **Catálogo**: itens de exemplo são somente leitura; use **Duplicar como local** e depois **Editar**.

**Tipos de artefato (contrato da saída):**
- **Catálogo → Tipos de artefato** lista os 8 tipos de exemplo e os locais. Cada tipo tem seções ordenadas (título, obrigatória, orientação). Crie um tipo local ou duplique um de exemplo.
- No **editor de workflow**, cada fase escolhe o tipo: *Automático* (pela chave da fase), *Livre* (sem validação) ou um tipo do catálogo. O editor mostra as seções e qual skill escreve cada uma.
- No formulário da **skill**, marque as seções que ela escreve (`tipo/seção`). Na execução, ela reescreve só essas seções; sem nenhuma no tipo da fase, revisa o artefato inteiro.
- Depois do pipeline, as seções obrigatórias são conferidas; se faltar alguma, o modelo recebe um pedido de correção só para elas. O artefato mostra "N seções obrigatórias ok" ou "Faltam: …".

- **Pelo VS Code:** abra esta pasta e pressione F5 ("Executar AI-DLC Workbench v2 · Figma"). Na janela *Extension Development Host*, o ícone **AI-DLC v2 · Figma** aparece na barra de atividades.
- **Pelo terminal**, abrindo **qualquer pasta**, por exemplo o repositório do código. Se o comando `code` não estiver no PATH, use o caminho completo `".../Visual Studio Code.app/Contents/Resources/app/bin/code"`.
  ```bash
  code --new-window --extensionDevelopmentPath="$(pwd)" /caminho/do/repositorio-do-codigo
  ```
- **Ambiente de demonstração com duas pessoas.** A pasta `../demo/` tem um remoto local, `remoto.git`, que faz o papel do repositório de artefatos da squad. No cadastro da squad, em **Repositório de artefatos**, use o caminho completo dele:
  ```bash
  echo "$(cd ../demo && pwd)/remoto.git"
  ```
  Abra duas janelas, uma por pessoa, em qualquer pasta. Cada perfil do VS Code tem o seu próprio clone gerenciado e o seu "quem é você":
  ```bash
  code --new-window --extensionDevelopmentPath="$(pwd)" ../demo/squad-pix-bruno
  ```
  ```bash
  code --new-window --extensionDevelopmentPath="$(pwd)" --profile Ana ../demo/squad-pix-ana
  ```
  As pastas `squad-pix-bruno` e `squad-pix-ana` servem aqui só como "pasta aberta qualquer"; a extensão não as usa mais. Em cada janela, indique a pessoa em **Configurações e equipe → Quem é você**. Os commits do clone gerenciado usam a identidade Git global da máquina.
- **Instalar como extensão (VSIX).** Gere o pacote e instale no VS Code. A geração não baixa nada: só usa o `zip` do sistema.
  ```bash
  npm run package
  ```
  ```bash
  code --install-extension dist/aidlc-workbench-figma-0.5.0.vsix
  ```
  Ou, no VS Code: Extensões → menu `…` → **Install from VSIX…**. O pacote leva só `src/`, `media/`, `package.json` e o README; testes e prévia ficam de fora. Com a v1 instalada, desative uma das duas, porque o chat `@aidlc` tem o mesmo nome.
- **Testes do núcleo e da integração com Git** (RN-xx):
  ```bash
  npm test
  ```
- **Prévia das telas no navegador.** Roda sem VS Code, com o estado em memória e sem o chat:
  ```bash
  PORT=5181 npm run preview
  ```
  Depois abra http://localhost:5181. Para a prévia usar um clone de verdade, defina `AIDLC_REPO`:
  ```bash
  AIDLC_REPO=/caminho/de/um/clone PORT=5182 npm run preview
  ```

## Roteiro rápido

1. **Primeiro uso.** Clique no ícone AI-DLC v2 · Figma. A sidebar mostra as boas-vindas, com as abas bloqueadas, e o painel abre no cadastro da squad.
   - "Preencher com squad de exemplo" carrega a Squad Pix fictícia: Ana (PO), Bruno (TL), Carla (Dev), Diego (QA), Elisa (Delivery) e Fábio (SRE). Você entra como Bruno.
   - Revise e clique em **Concluir cadastro**. Em seguida, conecte o repositório (próxima seção).
2. **Sidebar → PIX-123 → Solution Design → Executar.** Solution Design é executada pelo TL e aprovada pelo PO.
   - O drill-down abre sozinho, com o agente e as skills de 0 a 100%.
   - A revisão é do PO: troque "quem é você" para Ana e aprove ou rejeite com nota.
3. **PIX-200.**
   - Como Bruno, aparece **Sua vez** em Quality (revisar) e em Security Review (executar).
   - Execute Security Review enquanto Quality está em revisão.
   - Rejeite só uma das fases (Security Review é aprovada pelo PO) e pule a opcional.
4. **Painel → Workflows → Editar AI-DLC Padrão.**
   - Mude estágios, fases, agente e skills. A validação é ao vivo.
   - Clique em **Validar e publicar**. O diálogo mostra o diff e pede o changelog e um TL responsável.
5. **PIX-123 → banner "v3 disponível" → Ver o que muda → Migrar.**
6. **Catálogo e Marketplace.**
   - Instale o Privacy Reviewer com as skills recomendadas.
   - Tente instalar o Threat Modeler para ver o `CONFLICT`.
   - Crie uma skill local e atualize o Threat Modeler para 1.1.0.
7. **Configurações e equipe.**
   - Tente remover o único TL: a extensão recusa.
   - Use **Testar Teams** e veja o canal de saída **AI-DLC · Teams (simulado)**.
8. **Comandos** (Cmd+Shift+P → "AI-DLC v2 · Figma"):
   - **Restaurar exemplo** volta ao primeiro uso.
   - **Exportar estado bruto** abre o JSON num documento não salvo.

## Permissão por papel (RN-86..91)

Cada fase do workflow tem um papel **executor** e um **aprovador**. Por exemplo, Discovery é executada pelo PO e aprovada pelo TL. A pessoa é quem está indicado em "Quem é você".

| Regra | Quem pode | Ações |
|---|---|---|
| RN-86 | Papel **executor** da fase | executar, cancelar, editar o artefato (pegar a trava, publicar nova versão), conduzir a conversa de discovery (chat `@aidlc` e questionário) |
| RN-87 | Papel **aprovador** da fase | aprovar, rejeitar, devolver |
| RN-88 | Executor **ou** aprovador | pular uma fase opcional |
| RN-89 | Qualquer membro, se ninguém da squad tem o papel | todas as ações acima; a tela avisa "Ninguém com o papel X na squad" |

- **Ver é livre (RN-90).** Todo mundo vê o lifecycle, os artefatos e as conversas.
- **De quem é a vez.** Cada fase pronta ou em revisão mostra uma linha:
  - "Sua vez: revisar (TL)", em verde, quando a ação é sua;
  - "Vez do PO · Ana", com cadeado, quando é de outra pessoa.

  O card da demanda ganha o selo **Sua vez** quando há algo para você.
- **Controles sem permissão** ficam desabilitados, com o motivo no tooltip. Por exemplo: "Fase do TL para aprovar, rejeitar e devolver — você está como Dev (RN-87)".
- **Na revisão**, quem não aprova vê o artefato e uma nota dizendo quem decide, no lugar de Aprovar/Rejeitar.
- **Verificação no host (RN-91).** A regra é conferida antes de qualquer ação de fase, com o erro `FORBIDDEN`. Por isso vale igual para a sidebar, o chat `@aidlc` (`/discovery`, `/editar`) e a edição direta do arquivo no VS Code.
- **A trava de edição continua valendo por cima** (RN-75..77): entre pessoas do mesmo papel, e entre quem edita e quem aprova.
- **"Quem é você" é autodeclarado e fica só nesta máquina.** Na PoC a permissão organiza o fluxo, mas não é controle de acesso. No produto final o papel viria do login (GitHub/SSO).

## Colaboração pelo Git, chat e travas

1. **Conectar o repositório** (clone gerenciado, RN-92..95). A extensão pede a conexão logo depois do cadastro da squad e, enquanto não estiver conectada, a cada vez que o VS Code abre.
   - **O vínculo é o cadastro da squad.** Em **Repositório de artefatos**, use `owner/repo` (GitHub) ou a URL de clone (https, ssh ou caminho local).
   - **Clonar.** A extensão clona esse repositório numa pasta dela (`globalStorage` do VS Code). A pasta aberta no VS Code não importa: abra o repositório do código.
   - **Credenciais.** O clone usa primeiro o `git` direto, com a credencial já salva na máquina. Só se faltar credencial ele tenta o login do GitHub pelo VS Code. Depois, o Git roda em segundo plano sem prompt; sem credencial, aparece um aviso em vez de travar. A extensão nunca pede nem guarda senha ou token.
   - **Se o clone falhar**, o aviso tem o botão **Ver detalhes**, que abre o canal de saída **AI-DLC · Git** com cada passo e o erro do Git.
   - **Validação.** Confere o clone, o Git, a identidade, o remoto e a branch.
   - Sem `.aidlc/`: a extensão cria a estrutura com commit e push. Por padrão, leva junto as demandas que já estão nesta máquina, com artefatos e histórico.
   - Com `.aidlc/`: reutiliza a estrutura, e os dados do repositório substituem os locais. Um clone que já existe conecta sozinho ao abrir o VS Code.
   - O chip do repositório no cabeçalho mostra o estado e o botão de sincronizar. A cada 60 s a extensão busca o remoto e atualiza as demandas.
   - **Sem o repositório conectado**, nenhuma ação que muda demandas, artefatos, conversas ou workflows é aceita; só a configuração da squad.
   - **Se o clone der problema** (conflito ao integrar a equipe, rebase pela metade, `.git` danificado), a extensão abre como documentos não salvos o que ainda não foi publicado (artefatos alterados e commits locais, como diff) e só então volta o clone ao estado do remoto. **Configurações e equipe → Repositório Git → Clonar de novo** faz o mesmo e baixa tudo outra vez.
   - **Ver os artefatos fora da sidebar.** O clone não aparece no explorador. Em **Configurações e equipe → Repositório Git**:
     - **Adicionar artefatos ao workspace** põe o clone como pasta extra ("AI-DLC · artefatos"). Use isso para o **Copilot Agent** editar artefatos, ou para busca, explorador e histórico do Git. A trava e a publicação ao salvar continuam valendo.
     - **Abrir numa nova janela** abre só o clone.
2. **Discovery com o PO** (papel executor da fase).
   - Clique em **Conversar no chat @aidlc**, ou escreva no chat `@aidlc /discovery PIX-1`. O agente faz uma pergunta por vez; responda ali mesmo e escreva **concluir** quando o roteiro estiver coberto.
   - Sem Copilot, use **Questionário** na sidebar.
   - Depois, **Gerar história**. Com Copilot, o modelo escreve a história a partir da conversa; sem Copilot, sai o template com a conversa anexada.
3. **Editar artefatos** (papel executor da fase).
   - Abra o arquivo de uma destas formas: pelo botão **Editar**, por `@aidlc /abrir PIX-1` ou, com os artefatos no workspace, pelo explorador. Ao digitar, você pega a trava por 2 h.
   - Ctrl+S publica a nova versão para revisão e libera a trava. Os botões **Publicar nova versão** e **Liberar trava** também ficam no título do editor.
   - `@aidlc /editar PIX-1 inclua o limite por horário` pede a alteração ao Copilot; você revisa e salva.
   - Se outra pessoa publicou antes, nada é sobrescrito: abre um diff com a sua edição para mesclar.
4. **Devolver** (papel aprovador da fase). Numa fase aprovada ou pulada, clique em **Devolver** e informe o motivo. Com isso:
   - o estágio dela volta a ser o atual e os posteriores voltam a bloqueados;
   - os artefatos ficam no histórico como substituídos;
   - no Discovery, a conversa reabre para o PO complementar.

## Design

- **Tokens:** ficam como variáveis CSS no início de `media/styles.css` (`--bg`, `--surface`, `--muted`, `--border`, `--border-strong`, `--fg`, `--fg-muted`, `--accent`, `--on-accent`, `--info`, `--warning`, `--danger`, `--focus` e as versões `*-soft`). Os valores são os do modo Dark do Figma. Espaçamento 4/8/12/16/24/32; raios 4/6/8/999.
- **Tipografia:** base 13px com altura de linha 1,45; títulos em SemiBold; IDs, chaves e versões em JetBrains Mono.
- **Ícones:** `media/ui.js` contém os traçados Lucide usados (24px, traço 2), exibidos de 12 a 16px.
- **Badges:** recebem o ícone pelo rótulo conhecido (Bloqueada, Pronta, Em revisão, Aprovada, Rascunho, Sua vez …) ou pela variante. As notas recebem o ícone da sua cor.
- **LocalBanner:** o texto do Figma ("nada é enviado para GitHub, Teams ou LLM") deixou de ser verdadeiro desde a 0.3. Ficou "Teams simulado · avisos aparecem no canal de saída do VS Code".
- **Fora do Figma:** os estados de permissão por papel ("Sua vez", "Vez do PAPEL", controles desabilitados) ainda não estão no Figma (planejamento, seção 8.3).

## Estrutura

```
src/
  extension.js      host do VS Code: webviews, comandos, clone gerenciado, travas no editor, status bar, canal Teams simulado
  engine.js         autoridade do estado: fila, revisão (STALE_STATE), Git (pull/commit/push, 60 s, conflitos), simulador
  chat.js           participante @aidlc: /discovery, /status, /abrir, /editar (com checagem de papel)
  copilot.js        acesso ao modelo do Copilot (vscode.lm): escolha do modelo, streaming, permissões e erros legíveis
  pipeline.js       execução real da fase: agente + skills em sequência, prompts e rastro dos passos
  git/repo.js       clone (sem prompt), validação, estrutura .aidlc/, leitura e gravação, recuperação com edições guardadas
  core/             regras puras, sem vscode ou DOM
    actions.js      despachante do protocolo, bloqueio SETUP_REQUIRED e checagem de papel
    permissions.js  permissão por papel da fase (RN-86..91), FORBIDDEN e resumo para a interface
    workflow.js     validação RN-12..24, diff, rascunho e publicação
    lifecycle.js    execução, aprovação, rejeição, pulo e fechamento de estágio
    collab.js       devolver fase, travas, novas versões editadas e conversa de discovery (RN-70..77)
    migration.js    pré-visualização e migração RN-51..53
    catalog.js      catálogo e marketplace simulado RN-01..09 (instruções até 100.000, modelo preferido)
    instructions.js instruções de exemplo dos agentes e skills builtin
    artifacts.js    tipos de artefato (RN-100..104): tipos e seções de exemplo, seções por skill, mescla e validação do Markdown
    workspace.js    onboarding e configurações RN-60..69
    simulator.js    progresso simulado RN-56..57 (só com o pipeline real desligado)
    fixture.js      dados fictícios (seção 4.2)
    viewmodel.js    dados derivados enviados às webviews (validações, migrações, permissões)
media/
  styles.css        tokens e componentes do Figma
  ui.js             DOM + textContent, ícones Lucide, badges, diálogos, permissões na interface
  sidebar.js        Demandas, Lifecycle, Artefatos, Agente, Discovery, Migrar
  panel.js          Onboarding, Workflows, Editor, Catálogo, Marketplace, Configurações
  fonts/            IBM Plex Sans e JetBrains Mono (woff2) + licenças OFL
test/               node:test (core.test.js; git.test.js: remoto local e dois clones, Bruno TL e Ana PO;
                    managed.test.js: clone gerenciado, conflito com recuperação e clone danificado)
dev/                servidor de prévia (serve media/ e media/fonts/) e build-vsix.js (npm run package)
```

As webviews usam CSP estrita com nonce e não usam innerHTML. As fontes são carregadas da própria extensão (`font-src` do webview), sem CDN.

## Lacunas conhecidas

- **Modo Dark fixo.** Não há tema claro nem alto contraste: o Figma só tem o modo Dark. A 0.3.1 continua seguindo o tema do VS Code.
- **Identidade autodeclarada.** "Quem é você" é declarado pela própria pessoa, então a permissão por papel não é controle de acesso.
- **Ausências.** Não existe delegar nem "assumir" uma fase quando a pessoa do papel está ausente. Se o único TL estiver fora, as fases dele esperam.
- **Mesmo perfil.** Duas janelas do mesmo perfil do VS Code compartilham o "quem é você". Para testar entre pessoas, use outro perfil ou outra máquina.
- **Migração de estado v1 → v2 (RN-69).** Um estado de outra versão é tratado como inválido, e o usuário escolhe entre restaurar o exemplo e exportar o estado bruto.
- **Reordenação.** Arrastar e soltar existe só para mover fases entre estágios. Estágios e fases são reordenados por botões, o que atende a WCAG 2.5.7.
- **Template do artefato.** Não é editável na tela; a extensão usa o template padrão.
- **Clone gerenciado no VS Code real.** Testado com Git de verdade nos testes automáticos e na prévia, e com o repositório real da squad pelo `git` direto. O caminho de reserva, o login do GitHub pelo VS Code quando falta credencial, ainda não foi validado.
- **Uma squad por máquina.** A extensão conhece um repositório de artefatos por perfil do VS Code. Ela também não liga a demanda ao repositório ou à branch do código.
- **Commits diretos.** Cada ação vira um commit direto na branch atual; não há PR nem revisão de código das decisões.
- **Chat e Copilot pouco testados.** O pipeline das fases foi testado com um modelo falso (ordem dos passos, encadeamento, falhas e progresso). Com o Copilot de verdade, ainda precisa ser validado no VS Code, assim como o chat `@aidlc`.
- **Instruções no catalog.json.** As instruções ficam dentro de `.aidlc/catalog.json` no repositório, não em arquivos `.md` separados.
- **Caracteres fora do latino.** Ficam na fonte do sistema (ex.: "→"), porque as fontes empacotadas são só o subconjunto latino.
