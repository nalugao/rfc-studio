# Servidor MCP do RFC Studio

Deixa o Claude (Claude Code, Claude Desktop ou outro cliente MCP) ler e editar seus projetos do RFC Studio: “crie a RFC de um sistema de biblioteca”, “revise a RFC de reservas e diga o que falta”, “gere a migração SQL do projeto”.

É um servidor **stdio**: roda no seu computador e fala com o RFC Studio pela API, com um token de acesso pessoal.

## Instalar

1. No RFC Studio, abra **Conectar ao Claude** (rodapé da lateral) e crie um token. Copie na hora: ele não aparece de novo.
2. Baixe o código e instale as dependências (Node 20+):

   ```bash
   git clone https://github.com/nalugao/rfc-studio.git ~/rfc-studio
   cd ~/rfc-studio/mcp && npm install
   ```

3. Adicione ao Claude Code (`-s user` deixa disponível em qualquer pasta):

   ```bash
   claude mcp add rfc-studio -s user \
     -e RFC_STUDIO_URL=https://seu-rfc-studio.exemplo.com \
     -e RFC_STUDIO_TOKEN=rfcs_... \
     -- node ~/rfc-studio/mcp/server.js
   ```

   Confira com `claude mcp list`. A tela **Conectar ao Claude** monta esse comando com o endereço e o token certos.

Variáveis: `RFC_STUDIO_URL` (padrão `http://localhost:8080`) e `RFC_STUDIO_TOKEN` (obrigatória).

## Ferramentas

| Ferramenta | O que faz |
|---|---|
| `listar_projetos`, `abrir_projeto` | Lista e mostra um projeto (resumo estruturado ou o documento em Markdown) |
| `criar_projeto`, `editar_contexto` | Cria projeto (em branco ou do modelo) e preenche cabeçalho, problema, garantias, solução, desafio, regras gerais e formato de erro |
| `salvar_tabela`, `remover_tabela`, `organizar_tabelas` | Tabelas e colunas, por nome |
| `criar_relacao`, `remover_relacao` | FKs 1:N, 1:1 e N:N, inclusive para chaves compostas |
| `salvar_chave`, `remover_chave` | UNIQUE e índices de uma ou mais colunas |
| `salvar_regra`, `remover_regra` | Regras CHECK da tabela (valores permitidos de uma coluna vão em `allowedValues`, no `salvar_tabela`) |
| `salvar_erro`, `remover_erro` | Catálogo de erros (o código sai sozinho com o prefixo do projeto) |
| `salvar_endpoint`, `remover_endpoint` | Rotas, tabelas que leem e gravam, saídas com os erros do catálogo |
| `salvar_fluxo`, `remover_fluxo` | Diagramas de sequência |
| `ver_pendencias`, `exportar`, `salvar_versao` | Pendências da RFC; SQL, OpenAPI, Markdown ou Mermaid; versão nomeada no histórico |

Tudo é referenciado por **nome** (tabela, coluna, `"POST /loans"`, código de erro, nome do fluxo). Não há ferramenta para excluir projeto, e o próprio token também não consegue: excluir, publicar link e gerenciar tokens ficam só com o login no navegador.

Cada edição é gravada na hora com a trava de versão do app (se alguém gravou no meio, o servidor lê de novo e repete). Se o projeto estiver aberto no navegador, ele se atualiza quando você volta para a aba.

## Desenvolver

As regras (relações, chaves compostas, pendências, SQL, OpenAPI) vêm direto de `../frontend/src/lib`, as mesmas do app. Por isso o servidor roda a partir do repositório.

```bash
npm test        # operações (test/ops.test.js) e ferramentas por um cliente MCP em memória (test/tools.test.js)
```

`ops.js` tem as operações puras sobre o conteúdo; `tools.js` registra as ferramentas e faz o ciclo ler → alterar → gravar; `api.js` é o cliente HTTP.
