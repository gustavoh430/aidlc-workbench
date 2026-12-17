# AI-DLC Workbench — capacidades e funcionalidades

Dec 17, 2026 · @Gustavo

## Resumo

O AI-DLC Workbench é uma extensão do VS Code (com PoC também no IntelliJ) que conduz cada demanda da squad por um ciclo de desenvolvimento com IA: da conversa com o PO ao pull request, com papéis, aprovações e rastreabilidade. O processo é configurável por tela, sem código: workflows, agentes e skills ficam versionados no repositório Git da squad.

Este documento lista tudo o que o sistema faz hoje (versão **0.14.4**), o que está simulado na PoC e o que está planejado. A última seção é uma matriz para comparar com uma solução via linha de comando (CLI).

**Legenda de status**

| Status | Significado |
| --- | --- |
| Feito | Funciona na PoC 0.14.4, com testes (86 testes automatizados) |
| Simulado | Existe na interface e no fluxo, mas sem integração real (sem rede) |
| Planejado | Decidido ou discutido, ainda não construído |

**Números da PoC:** 2 superfícies (barra lateral e painel), 29 telas especificadas e mais as telas M1 a M7d, 10 tours guiados, 5 comandos de chat, 18 comandos do VS Code, 13 tipos de artefato prontos.

## 1. Interface visual

A interface tem duas superfícies: a **barra lateral** (trabalho do dia a dia) e o **painel** (configuração da squad). Tudo em pt-BR, com tema próprio, fontes e ícones empacotados.

### Barra lateral

| Funcionalidade | O que faz | Status |
| --- | --- | --- |
| Cabeçalho com chip do repositório | Mostra se está ligada ao repositório da squad; um clique conecta, sincroniza ou mostra a situação | Feito |
| Atalhos | Abrem o painel: configuração, configurações da squad e Ajuda (?) | Feito |
| Quatro abas | Demandas, Lifecycle, Artefatos e Agente | Feito |
| Abas bloqueadas até o cadastro | Cadeado nas abas e no menu enquanto a squad não está cadastrada | Feito |
| Faixas de aviso | Teams simulado, repositório desconectado, modo demo, nova versão do workflow | Feito |
| Demandas: busca e filtros | Busca por chave ou título; filtro por workflow e status | Feito |
| Card da demanda | Chave, workflow@versão, estágio atual, fases com status, progresso, papéis | Feito |
| Selo “Sua vez” | Aparece quando a próxima ação é do seu papel | Feito |
| Lifecycle por estágios | Estágios em ordem; só o atual liberado; fases paralelas lado a lado | Feito |
| Detalhamento da fase | Agente e cada skill com anel de progresso e %; estado de cada passo (feito, falhou, não rodou) | Feito |
| Estados da fase | Bloqueada, pronta, executando, em revisão, aprovada, falhou, pulada, devolvida, com advertência (⚠) | Feito |
| Linha de permissão | “Sua vez: executar (TL)” ou “Vez do PO · Ana” com cadeado; botões sem permissão desabilitados com o motivo | Feito |
| Aba Artefatos | Texto gerado, proveniência, versões, travas, conflito, aprovar ou rejeitar | Feito |
| Aba Agente | Agente e skills da versão fixada, entradas obrigatórias e o status delas | Feito |
| Questionário do Discovery | Perguntas do roteiro com resposta, autor e horário | Feito |
| Botões em gravação | Botão com indicador e barra “Gravando no repositório…” | Feito |
| Zona de cancelar | Cancelar a demanda pedindo a chave e o motivo | Feito |

### Painel

| Tela | O que faz | Status |
| --- | --- | --- |
| Cadastro da squad (3 passos) | Squad, equipe e papéis, revisar e concluir; “preencher com squad de exemplo” | Feito |
| Workflows | Lista com versão publicada, rascunho, fases, demandas ativas e padrão; criar, duplicar, editar, arquivar | Feito |
| Editor de workflow | Estágios ordenáveis, fases por estágio, propriedades da fase, validação ao vivo | Feito |
| Seletor de agente e skills | Busca e filtros, skills compatíveis com caixa de seleção e ordem | Feito |
| Validar e publicar | Erros com link para o campo, diferenças da versão anterior, changelog, TL responsável | Feito |
| Catálogo | Agentes, skills e tipos de artefato; origem, versão, uso; duplicar como local; definição no repositório | Feito |
| Criar ou editar item | Formulário com cabeçalho do manifesto, modelo, papéis, tags, layout de seções | Feito |
| Marketplace | Busca, filtros, detalhe com changelog e compatibilidade, instalar | Simulado |
| Configurações e equipe | Squad, repositório, branch, Teams, papéis, membros, “você”, restaurar exemplo | Feito |
| Ajuda | Tours por funcionalidade, busca, capítulos, continuar de onde parou | Feito |

### Qualidade de interface

- Estados obrigatórios em cada tela: vazio, erro, carregando, somente leitura e foco de teclado.
- Acessibilidade: navegação por teclado, `aria-busy` nos botões em gravação, contraste do tema.
- Segurança da interface: conteúdo só por texto (sem HTML injetado), CSP estrita.
- Design de referência no Figma (29 telas e telas M1 a M7d) e fluxos no FigJam.

## 2. Demandas, fases, papéis e aprovações

| Funcionalidade | O que faz | Status |
| --- | --- | --- |
| Cadastro obrigatório da squad | Nada é liberado até ter nome, repositório, workflow padrão, ao menos um TL e “quem é você” | Feito |
| Criar demanda | A partir de um workflow publicado; ganha a chave da squad (ex.: PIX-201) | Feito |
| Versão fixada | A demanda fica presa à versão do workflow em que nasceu | Feito |
| Estágios e fases em paralelo | Fases do mesmo estágio rodam juntas; o estágio fecha quando todas forem aprovadas ou puladas | Feito |
| Papel executor e papel aprovador | Cada fase diz quem executa, edita e conversa, e quem aprova, rejeita e devolve | Feito |
| Conversa com o PO (Discovery) | Roteiro de perguntas antes de gerar a história, pelo chat ou pelo questionário; mínimo de respostas | Feito |
| Revisar o artefato | Proveniência (workflow, agente e skills com versão), validação das seções obrigatórias | Feito |
| Aprovar ou rejeitar | Rejeitar pede nota e devolve só a fase; aprovar libera o próximo estágio | Feito |
| Devolver fase aprovada | Com motivo obrigatório; o estágio reabre e os seguintes voltam a bloqueados; o agente recebe o motivo | Feito |
| Pular fase opcional | Com justificativa registrada no histórico | Feito |
| Migrar para versão nova do workflow | Mostra fases novas, alteradas, movidas ou removidas; nada já feito se perde | Feito |
| Cancelar demanda | Pede a chave e o motivo | Feito |
| Histórico de eventos | Tudo o que aconteceu na demanda, com quem e quando | Feito |
| Avisos a cada movimentação | Mensagem pessoal a quem tem a vez, com o que fazer e link para abrir no VS Code | Simulado (canal de saída) |

## 3. Execução com IA

Cada fase roda um **agente** e depois cada **skill**, em sequência, no modelo do Copilot do VS Code. O resultado é um artefato com seções verificadas.

| Funcionalidade | O que faz | Status |
| --- | --- | --- |
| Pipeline agente + skills | Cada passo complementa o rascunho; a ordem das skills é a prioridade | Feito |
| Modelo do Copilot | Usa o modelo escolhido no chat (inclusive o Auto) ou o preferido do item | Feito |
| Chat @aidlc | `/executar`, `/discovery`, `/status`, `/abrir`, `/editar`; mostra cada passo, as leituras do código e o texto gerado | Feito |
| Execução pela barra lateral | Botão Executar com progresso por passo, em segundo plano ou pelo chat | Feito |
| Leitura do código da aplicação | O modelo lista, lê e busca arquivos do repositório aberto | Feito |
| Executar comandos permitidos | Só os comandos do cabeçalho, com confirmação da pessoa em cada um | Feito |
| Gravar código numa branch | Os arquivos gerados vão para `aidlc/<chave>-<título>` no repositório da aplicação | Feito |
| Compilar e corrigir | Depois de gravar, a pipeline compila; se falhar, o modelo recebe o log e corrige, até 3 vezes | Feito (0.14.4) |
| Abrir pull request | Ao aprovar ou ao concluir a fase, em rascunho, ligado à fase | Feito |
| Várias aplicações | Fase “por aplicação” roda uma vez por repositório impactado, em paralelo, clonando se preciso | Feito |
| Pausa para aprovação | A pipeline espera alguém continuar, refazer com nota ou parar | Feito |
| Validação do artefato | Confere as seções obrigatórias do tipo; um reparo automático se faltar algo | Feito |
| Sinais de falha e atenção | O passo pode terminar como FALHA (bloqueia) ou ATENÇÃO (⚠, não bloqueia) | Feito |
| Volta automática | Falha de código devolve a demanda à fase indicada, com relatório, até 3 vezes | Feito |
| Retomar do passo que falhou | Mostra a skill exata que falhou; retoma dela sem refazer o resto | Feito |
| Orientação ao executar de novo | Texto livre, sem limite, que vai ao modelo como prioridade | Feito |
| Log completo da falha | Comando, código de saída, problemas e o log, num documento | Feito |
| Pode seguir se falhar | Opção no workflow para fases que não devem travar o estágio | Feito |

## 4. Configuração do processo (sem código)

| Funcionalidade | O que faz | Status |
| --- | --- | --- |
| Workflow configurável | Estágios, fases, agente, skills, papéis, entradas, artefato, conversa e orientação por fase | Feito |
| Rascunho, validação e publicação | Qualquer membro edita; só um TL publica; cada publicação é uma versão nova | Feito |
| Workflow derivado | Duplicar um workflow para criar variações | Feito |
| Catálogo de agentes e skills | Itens prontos, locais e do marketplace; duplicar como local para adaptar | Feito |
| Definições no repositório | Cada agente e skill é um arquivo `.md` em `.aidlc/` do repositório da squad, editável e versionado | Feito |
| Tipos de artefato | Seções obrigatórias e opcionais; 13 prontos (Discovery, Histórias, Solution Design, Plano, PR, Testes, Ameaças, Entrega, Observabilidade, Testes automatizados, Documentação, CHG ServiceNow, Dashboard Dynatrace) | Feito |
| Consome e produz | Cada item declara quais artefatos lê e qual cria; o editor avisa o que falta | Feito |
| Marketplace | Buscar e instalar agentes e skills | Simulado |

**Cabeçalho do manifesto** (o comportamento de cada agente ou skill, sem código):

| Chave | Para que serve |
| --- | --- |
| `consome` / `produz` | Artefatos de entrada e de saída |
| `ferramentas` | ler-codigo, listar-arquivos, ler-arquivo, buscar-no-codigo, executar-comando |
| `comandos` | A lista exata de comandos permitidos |
| `compilar` | Compilação automática depois de gravar, com correção (0.14.4) |
| `ao-concluir` | aplicar-no-workspace, pausar-para-aprovacao |
| `pull-request` | ao-aprovar ou ao-concluir |
| `por-aplicacao` | Roda uma vez por repositório impactado |
| `sinais` | falha, atencao, com critérios no texto |
| `falha-volta-para` | Fase para onde a demanda volta em falha de código |
| `modelo` | Família de modelo preferida |

## 5. Artefatos, colaboração e Git

| Funcionalidade | O que faz | Status |
| --- | --- | --- |
| Repositório da squad como fonte de verdade | Squad, catálogo, workflows, demandas, artefatos e travas ficam no Git; sem servidor nem banco | Feito |
| Clone gerenciado | A extensão clona e conecta o repositório; recupera com edições guardadas em caso de conflito | Feito |
| Sincronização | Pull e push automáticos a cada ação; “Sincronizar agora” | Feito |
| Versões do artefato | Cada geração ou edição é uma versão; a decisão vale para a última | Feito |
| Editar com trava | Quem edita trava o artefato; ninguém aprova enquanto isso; publicar libera | Feito |
| Conflito de edição | Cartão com diff e descartar | Feito |
| Abrir no editor | Artefato como documento Markdown no VS Code | Feito |
| Artefatos no workspace | Adiciona os artefatos ao workspace para o Copilot Agent e a busca | Feito |
| Credenciais | Usa o Git já configurado na máquina; a extensão nunca pede nem guarda senha ou token | Feito |
| Exportar estado | Estado bruto num documento não salvo | Feito |

## 6. Ajuda e aprendizado

A tela **Ajuda** reúne 10 tours guiados, em 3 grupos, com busca pelo que a pessoa quer fazer (“pular uma fase”, “membros”). Os tours rodam num **modo demo** em memória, sem mexer nos dados reais, com balão, destaque e o botão **Faça por mim**. Dá para parar e continuar do capítulo em que parou.

| Grupo | Tour | Pergunta que responde |
| --- | --- | --- |
| Primeiros passos | Cadastrar a squad (modo guia) | Como cadastro a squad, a equipe e os papéis? |
| Primeiros passos | Conhecer a tela inicial | O que é cada parte da barra lateral? |
| Demandas | Uma demanda do início ao fim (9 capítulos) | Criar, conversar com o PO, executar, revisar, advertência e trava, devolver, falha, abas, paralelo, pular, migrar e cancelar |
| Configuração | Criar um workflow novo | Como criamos um workflow? |
| Configuração | Criar um agente ou uma skill | Como adicionamos um agente ou uma skill? |
| Configuração | Skill no agente, agente no workflow | Como montamos a fase? |
| Configuração | Configurar o comportamento | Quais as opções de configuração? |
| Configuração | O que consome e o que produz | Como decidimos entradas e saídas? |
| Configuração | Configurações e equipe | Como mantemos squad, equipe e repositório? |

Outros recursos de ajuda:

- Faixa de aceite do tour no primeiro uso (Fazer o tour, Agora não, Não mostrar de novo).
- Comando “Fazer um tour guiado” e “Ajuda: tours por funcionalidade”.
- Explicação de cada chave do cabeçalho direto no formulário do catálogo.
- Guia de agentes e skills (documento) e README.

## 7. Integrações e segurança

| Item | Situação | Status |
| --- | --- | --- |
| GitHub (Git e PRs) | Branch, commit, push e PR em rascunho no repositório da aplicação | Feito |
| Copilot do VS Code | Modelos pelo `vscode.lm` | Feito |
| Microsoft Teams | Aviso pessoal a quem tem a vez, com link para o VS Code; hoje vai para um canal de saída local | Simulado |
| Marketplace | Lista local e fictícia, sem rede | Simulado |
| ServiceNow | Tipo de artefato CHG pronto; sem abertura automática da requisição | Parcial |
| Dynatrace | Tipo de artefato do dashboard; sem criação automática | Parcial |
| IntelliJ | PoC do plugin rodando a mesma lógica (JCEF) | Em andamento |
| Figma | Design de referência das telas e fluxos | Feito |

**Segurança**

- Cada comando roda só se estiver na lista do item e depois de confirmação da pessoa.
- A extensão nunca pede, lê ou guarda credenciais.
- Webview com CSP estrita e conteúdo só por texto.
- Permissão por papel da fase (organiza o fluxo; na PoC, “quem é você” é autodeclarado).

## 8. Planejado e ainda não feito

| Item | O que falta | Origem |
| --- | --- | --- |
| Bot do Teams | Mensagens pessoais reais (chat 1:1) com botões Abrir no VS Code e Ver artefato | RN-121, próximos passos |
| Acesso ao ServiceNow | Abrir a CHG automaticamente a partir do artefato | Apresentação à gestão |
| Marketplace real | Fonte da empresa (repositório Git ou Harness) e aprovação de itens novos | Questão 3 |
| Publicar itens locais no marketplace | Compartilhar agentes e skills entre squads | Questão 4 |
| Papel vindo do login | Papel pelo GitHub ou SSO, com proteção de branch, no lugar do “quem é você” | Questão 9 |
| Decisões por PR | Aprovar e publicar workflow passando por PR com revisão de TL | D-06, questão 5 |
| Delegar ou assumir fase | Ausências: delegar a outra pessoa ou o TL assumir com justificativa | Questão 8 |
| Tomar trava | TL assume uma trava de quem está ausente | Questão 6 |
| Workflows e catálogo do Harness/OKF | `CatalogProvider` e `WorkflowRepository` no lugar da persistência atual | Arquitetura |
| Plugin IntelliJ completo | Plataforma final; hoje é PoC | IJ1 |
| Tema claro e alto contraste | Definir se segue o tema da IDE ou o Figma | Questão 10 |
| Tour “o que mudou” e tours por papel | Novidades de cada versão; roteiro diferente para PO e Dev | Questão 13 |
| Compilar nas outras skills que gravam código | Observabilidade e libs vulneráveis | 0.14.4 |
| Validar num projeto Maven real | Primeira execução da CORE-3 com a 0.14.4 | T23 |
| Rodar os planos do Figma | Telas M1 a M7d no Figma e fluxos no FigJam | D03, D04 |
| Estimativa e incrementos | Prazos, incremento 1, linha de base, revisão por incremento | Apresentação à gestão |

## 9. Matriz de comparação

Preencha a última coluna com o que a outra solução oferece (Sim, Não, Parcial). As linhas estão agrupadas pelo que costuma faltar numa ferramenta de linha de comando.

| Capacidade | AI-DLC Workbench | Solução CLI |
| --- | --- | --- |
| **Uso e adoção** |  |  |
| Interface visual dentro da IDE (barra lateral e painel) | Sim |  |
| Usável por PO, QA e Delivery sem terminal | Sim |  |
| Tours guiados com modo demo e Faça por mim | Sim |  |
| Ajuda com busca por tarefa | Sim |  |
| Cadastro guiado da squad | Sim |  |
| **Processo** |  |  |
| Workflow configurável por tela, sem código | Sim |  |
| Estágios com fases em paralelo | Sim |  |
| Versões do workflow com migração das demandas | Sim |  |
| Papéis por fase: quem executa e quem aprova | Sim |  |
| Aprovar, rejeitar, devolver, pular, cancelar | Sim |  |
| Conversa guiada com o PO antes de gerar a história | Sim |  |
| **Execução com IA** |  |  |
| Agente + skills em sequência, com progresso visível | Sim |  |
| Comportamento por manifesto (ferramentas, comandos, ações) | Sim |  |
| Leitura do código da aplicação | Sim |  |
| Comandos só com lista permitida e confirmação | Sim |  |
| Compilar e corrigir com o log | Sim |  |
| Várias aplicações em paralelo | Sim |  |
| Retomar do passo que falhou, com orientação | Sim |  |
| Log completo da falha | Sim |  |
| **Artefatos e governança** |  |  |
| Tipos de artefato com seções obrigatórias validadas | Sim |  |
| Proveniência (workflow, agente e skills com versão) | Sim |  |
| Versões, trava de edição e conflito | Sim |  |
| Estado compartilhado no Git, sem servidor | Sim |  |
| PR automático ligado à fase | Sim |  |
| Avisos a quem tem a vez (Teams) | Simulado |  |
| **Plataforma** |  |  |
| VS Code | Sim |  |
| IntelliJ | PoC |  |
| Marketplace de agentes e skills | Simulado |  |

**Diferenciais para destacar**

1. **Qualquer papel usa.** Barra lateral, painel e chat substituem comandos e arquivos de configuração.
2. **O processo é dado, não código.** A squad muda o workflow e publica uma versão, sem quebrar as demandas em andamento.
3. **Governança embutida.** Papéis, aprovações, travas, versões e proveniência em cada artefato.
4. **Falha não trava a squad.** Mostra a skill exata, o log completo, e retoma do passo com orientação.
5. **Aprende-se na própria ferramenta.** Dez tours em modo demo, sem risco aos dados reais.
