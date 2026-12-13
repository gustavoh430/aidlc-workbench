# Figma: o que falta aplicar

Atualizado para o planejamento 2.7 e a PoC 0.4.0 (13/12/2026).

Tudo abaixo é feito pelo plugin local "AI-DLC Workbench — telas e fluxos (2.6)". Ele fica em `figma-plugin/`, com uma cópia em Downloads → aidlc-figma-plugin.

## Como rodar

1. No Figma desktop, abra o arquivo **"AI-DLC Workbench v2 — Telas"**.
2. Vá em Plugins → Development → **AI-DLC Workbench — telas e fluxos (2.6)**. Se o plugin não aparecer, importe-o de novo: Plugins → Development → Import plugin from manifest → `manifest.json` da pasta em Downloads.
3. Abra o FigJam **"AI-DLC Workbench v2 — Fluxos"** e rode o mesmo plugin.

Rodar de novo é seguro: o plugin não renumera duas vezes e recria só o que ele mesmo criou.

## O que o plugin faz no arquivo de Telas

**Organização (v0.3)**
- Junta as telas numa única página, "01 Telas (01–29)".
- Cria as telas 22 e 29.
- Renumera as telas de 01 a 29 e as organiza em quatro faixas.
- Separa as cópias duplicadas numa linha final, "DUPLICADAS".

**Componentes novos na página 00 (2.6)**

Ficam abaixo do conteúdo que já existe, sob o título "PERMISSÃO POR PAPEL (2.6)":
- **Nota neutra:** fundo muted, cadeado e texto 11 em fg-muted. Tem a propriedade de texto "Texto".
- **Linha de vez da fase:** variantes `Tipo=Sua vez` (accent, Medium, ícone circle-play) e `Tipo=Outros` (fg-muted, cadeado). O recuo é de 34px e a propriedade de texto é "Texto".
- **Badge · Sua vez:** mesma anatomia do Badge, em accent sobre accent-soft.
- **Tooltip do motivo:** o texto exibido nos botões desabilitados por papel.

**Faixa nova na página de telas (2.6)**

Fica abaixo de todas as faixas, com o título "PERMISSÃO POR PAPEL":

| Tela | O que mostra |
|---|---|
| P1 · Demandas (tela 07) | Card com o selo **Sua vez** |
| P2 · Lifecycle como TL (telas 09/10) | "Sua vez: revisar/executar (TL)"; Devolver desabilitado, com tooltip |
| P3 · Lifecycle como Dev (telas 09/10) | "Vez do TL · Bruno"; "Ver artefato"; Executar e Pular desabilitados; caso "Ninguém com o papel SRE" |
| P4 · Discovery (telas 11/12) | Nota "você pode acompanhar a conversa, mas não responder"; botões desabilitados |
| P5 · Revisão do artefato (tela 14) | Nota com o motivo e quem decide, no lugar de Aprovar/Rejeitar |
| P6 · Chat `@aidlc` (tela 19) | Resposta de `/editar` com o motivo |

Os botões desabilitados usam o componente Button com opacidade de 45%.

**Texto do LocalBanner**

O plugin troca o texto antigo, "nada é enviado para GitHub, Teams ou LLM", por "Teams simulado · avisos aparecem no canal de saída do VS Code". A troca vale para o componente e para as instâncias em todas as páginas.

## O que o plugin faz no FigJam

- Os 5 fluxos da seção 7.6.
- **Novo (2.7):** o fluxo "Conectar com clone gerenciado" (RN-92..95).
- **Novo:** o fluxo 7.7, "Quem pode agir na fase" (papel, depois trava, depois regra da transição).
- **Novo:** a máquina de estados 7.2 com o dono de cada transição (executor ou aprovador).

## Ainda falta

- **Telas do clone gerenciado (2.7), fora do plugin.** Ajustar à mão ou pedir uma nova versão do plugin:
  - **05 Repositório — sem conexão:** sem "pasta aberta" nem "Usar o remoto aberto". O texto explica que a extensão guarda o próprio clone e que a pasta aberta é livre; um único botão, "Clonar {repo}". Variante "clone inválido", com "Clonar de novo".
  - **06 Validar e criar/reutilizar:** a primeira verificação vira "Clone da extensão (independe da pasta aberta)", com o caminho.
  - **29 Configurações → Repositório Git:** linha "Clone da extensão" no lugar de "Pasta"; botões "Clonar repositório da squad" e "Clonar de novo"; bloco "Ver os artefatos fora da barra lateral", com "Adicionar artefatos ao workspace" e "Abrir numa nova janela".
- **Conferir o resultado no Figma.** O plugin foi testado só num simulador da API do Figma, fora do Figma. Se algo sair fora do lugar, rode o inspetor (Downloads → aidlc-figma-inspetor) e envie o JSON.
- **Encaixar os estados P1–P6 nas telas originais**, se preferir assim. Hoje eles ficam numa faixa separada, para não mexer nas telas aprovadas.
