# AI-DLC Workbench

Provas de conceito de uma extensão do VS Code para o workflow configurável do AI-DLC (interface em pt-BR, dados fictícios).

| Pasta | O que é |
|---|---|
| [`aidlc-workbench-figma/`](aidlc-workbench-figma/) | **v2 · PoC 0.4.0**: interface fiel ao design system do Figma, permissão por papel da fase e clone gerenciado do repositório da squad. Veja o [README](aidlc-workbench-figma/README.md). |
| [`aidlc-workbench-intellij/`](aidlc-workbench-intellij/) | **PoC do plugin IntelliJ 0.1.1**: roda a v2 sem alterá-la num processo Node, com as telas no navegador embutido do IntelliJ. Veja o [README](aidlc-workbench-intellij/README.md). |
| [`aidlc-workbench/`](aidlc-workbench/) | **v1 · PoC 0.3.1**: mesma base, com as cores do tema do VS Code. Congelada como referência. |
| [`AI-DLC_Workbench_v2_Planejamento.md`](AI-DLC_Workbench_v2_Planejamento.md) | Planejamento (versão 2.7): regras RN-xx, protocolo, fluxos, telas, backlog e decisões. |
| [`figma-plugin/`](figma-plugin/) | Plugin local do Figma que organiza as telas e desenha os fluxos e os estados de permissão. |
| [`figma-pendente/`](figma-pendente/) | O que ainda falta aplicar no Figma e como rodar o plugin. |

## Rodar a v2

```bash
cd aidlc-workbench-figma
npm test
```

No VS Code, abra `aidlc-workbench-figma/` e pressione F5. Detalhes, demo e lacunas no [README da v2](aidlc-workbench-figma/README.md).

O ambiente de demonstração (`demo/`, com um remoto Git local) não vai para o repositório. Para recriar, crie um remoto vazio com `git init --bare -b main demo/remoto.git` e use o caminho dele como "Repositório de artefatos" no cadastro da squad.
