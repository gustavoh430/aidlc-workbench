# AI-DLC Workbench · plugin IntelliJ (PoC 0.1.1)

Leva a extensão v2 ([`aidlc-workbench-figma/`](../aidlc-workbench-figma/)) para o IntelliJ **sem copiar nem alterar a lógica**. O plugin inicia um processo Node que carrega o mesmo `src/extension.js` da v2; uma camada ([`host/vscode-shim.js`](host/vscode-shim.js)) imita a parte da API do VS Code que a extensão usa e repassa ao plugin Java:

| No VS Code | No IntelliJ |
|---|---|
| Barra lateral (webview) | Janela **AI-DLC** à direita, aba **Workbench** (navegador embutido JCEF) |
| Painel de configuração | Aba de editor **AI-DLC · Configuração** |
| Canais de saída (Git, Teams simulado) | Aba **Saída** da janela AI-DLC |
| Item da barra de status | Item da barra de status (o clique sincroniza ou clona) |
| Avisos com botões | Notificações com ações; avisos modais viram diálogos |
| Paleta de comandos `AI-DLC v2` | Menu **Tools → AI-DLC**; publicar e liberar trava também no menu de contexto do editor |
| Abrir artefato, diff de conflito, documento não salvo | Editor, diff e arquivo em memória do IntelliJ |
| Editar artefato pega a trava; Ctrl+S publica | Editar pega a trava; **Cmd+S** (Salvar) publica. O salvamento automático do IntelliJ não publica |
| Adicionar artefatos ao workspace | A pasta do clone vira raiz de conteúdo do módulo |
| `globalState` e pasta da extensão | `state.json` e clones em `<pasta de sistema do IntelliJ>/aidlc-workbench/storage` |

Regras, Git, clone gerenciado, permissões por papel e telas são os da v2. Os textos que citam o VS Code são trocados para IntelliJ na camada.

## Requisitos

- IntelliJ 2026.1 (build 261) ou mais novo, com o navegador embutido (JCEF, padrão).
- **Node.js 18 ou mais novo** na máquina. O plugin procura em `AIDLC_NODE`, no `PATH`, em `/opt/homebrew/bin`, `/usr/local/bin` e na versão mais nova do `nvm`.
- Git com as credenciais da máquina, como na v2.

## Gerar e instalar

```bash
node build.js
```

O build não baixa nada e não usa Gradle: compila o Java com o JDK da máquina (`javac --release 21`) contra os jars do IntelliJ instalado (`IDEA_HOME`, ou o IntelliJ em `~/Desktop` ou em `/Applications`), embute o processo Node (`host/` + `src/`, `media/` e `package.json` atuais da v2) e gera `dist/aidlc-workbench-intellij-0.1.1.zip`. As ações do menu saem do `package.json` da v2.

No IntelliJ: **Settings → Plugins → ⚙ → Install Plugin from Disk…** → escolha o zip → reinicie. No primeiro uso a janela AI-DLC abre sozinha e leva ao cadastro da squad.

## Testes

```bash
npm test
```

Testam o processo Node como o plugin o usa (linhas JSON no stdin/stdout): página com CSS, fontes e scripts embutidos; ativação da v2 e cadastro no primeiro uso; resposta à tela e estado em arquivo; avisos com botões; clone gerenciado de um remoto local e conexão.

## Estrutura

```
host/main.js          processo Node: protocolo JSON por linha, globalState → state.json, carrega a v2
host/vscode-shim.js   API do VS Code imitada (janelas, editor, diff, avisos, comandos) e página embutida
src/main/java/...     plugin: processo Node, telas JCEF, painel, barra de status, ouvintes do editor, ações
src/main/resources/   plugin.xml (as ações entram no build) e ícone
build.js              compila, empacota e gera o zip
test/                 testes do processo Node
```

## Lacunas

- **Validação no uso real.** No IntelliJ isolado, a janela AI-DLC e o painel de cadastro abrem e respondem (conferido pelo depurador do navegador embutido). Ainda falta conferir o fluxo de edição com trava e publicação. Diagnóstico: o idea.log registra cada tela carregada e conectada, e os erros de JavaScript das telas.
- **Chat `@aidlc` e modelo do Copilot.** Plugins do IntelliJ não têm acesso ao chat nem ao modelo do Copilot. O discovery fica no questionário e a geração de artefatos usa o template.
- **Node obrigatório.** O dev precisa do Node instalado. No produto final, a proposta é portar o núcleo para Kotlin usando os testes como especificação (decisão D-IJ1).
- **Pasta de dados por versão.** O estado e os clones ficam na pasta de sistema do IntelliJ, que muda a cada versão; ao atualizar o IntelliJ, a extensão clona de novo.
