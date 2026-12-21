# RFC — RFC Studio

**Time:** Natalia · **Data:** 14/12/2026 · **Versão:** 0.1 · **Status:** Implementado

## Contextualização

### Entendendo o problema

Antes de escrever código, uma boa entrega de backend passa por uma RFC: o problema, as garantias, a solução macro, as rotas, o banco, os fluxos e os erros. Na prática, isso fica espalhado entre um documento de texto, uma ferramenta de diagrama, uma planilha de erros e um arquivo `.sql` — e as partes deixam de concordar entre si.

O RFC Studio junta tudo num lugar só, com as peças ligadas: a saída de um endpoint escolhe um erro do catálogo, um fluxo pertence a um endpoint, uma FK aponta para uma coluna de verdade. Daí sai o documento completo e uma lista do que ainda falta decidir.

Quem usa: pessoas desenvolvedoras planejando um serviço — em bootcamps, faculdade, trabalho ou projetos pessoais. Cada pessoa tem a própria conta e os próprios projetos.

O serviço precisa sustentar estas garantias:

- **Nada se perde em silêncio:** uma gravação nunca sobrescreve outra feita em outra aba ou dispositivo sem avisar. _Se falhar, horas de planejamento somem sem ninguém perceber._
- **Cada projeto é só de quem criou:** ninguém lê nem altera projeto de outra conta, nem descobre que ele existe. _Se falhar, planejamentos privados vazam._
- **Salvar sem botão:** o que é digitado vai para o servidor sozinho, em segundos.

**Fora do escopo desta entrega:**

- Compartilhar projeto com outras pessoas ou editar em conjunto
- Histórico de versões navegável
- Gerar código a partir da RFC

### Explicando a solução de forma macro

Um backend Spring Boot com três entidades — `users`, `folders` e `projects` — e um frontend React. O conteúdo da RFC de cada projeto (contexto, tabelas, endpoints, fluxos, erros) é um documento JSON guardado numa coluna `jsonb`; dono, pasta, nome e versão são colunas comuns.

O frontend edita o documento localmente e grava o documento inteiro alguns instantes depois da última alteração, mandando junto a versão que leu. O backend só aceita a gravação se a versão bater; senão responde 409 e o frontend oferece carregar a versão salva ou gravar por cima.

Login com e-mail e senha (BCrypt) e token JWT assinado com HS256, sem sessão no servidor. Toda consulta filtra pelo dono; projeto de outra conta responde como inexistente.

**Alternativas descartadas:**

- **Modelar o conteúdo em tabelas (`endpoints`, `errors`, `flows`, `steps`…):** dez tabelas e dezenas de rotas para um documento que é sempre lido e gravado inteiro. Ver [ADR 0001](adr/0001-conteudo-em-jsonb.md).
- **Gravar cada campo separadamente (PATCH por alteração):** muitas requisições e conflitos parciais difíceis de explicar para quem usa.
- **Último a gravar vence:** simples, mas quebra a garantia de não perder trabalho.
- **Sessão com cookie:** exigiria proteção contra CSRF; com o token no cabeçalho, a API fica stateless e simples de hospedar.

## Implementação

### Rotas

| Método | Caminho | O que faz | Entrada | Saídas (status e quando) |
|---|---|---|---|---|
| POST | `/api/auth/register` | Cria conta e devolve o token (aberta) | name, email, password (8 a 72) | 201; 400 `RS000001`; 403 `RS000005` cadastro desativado; 409 `RS000004` e-mail já cadastrado |
| POST | `/api/auth/login` | Devolve o token (aberta) | email, password | 200; 401 `RS000003` e-mail ou senha incorretos |
| GET | `/api/auth/me` | Dados de quem está logado | — | 200; 401 `RS000002` |
| GET | `/api/config` | Configuração pública: cadastro aberto? (aberta) | — | 200 |
| GET | `/api/folders` | Lista as pastas | — | 200 |
| POST | `/api/folders` | Cria pasta | name | 201; 400 `RS000001` |
| PUT | `/api/folders/{id}` | Renomeia pasta | name | 200; 404 `RS000101` |
| DELETE | `/api/folders/{id}` | Exclui pasta; os projetos ficam sem pasta | — | 204; 404 `RS000101` |
| GET | `/api/projects` | Lista projetos, sem o conteúdo | — | 200 |
| POST | `/api/projects` | Cria projeto (em branco ou importado) | name, folderId, content | 201; 400 `RS000001`; 404 `RS000101`; 413 `RS000203` |
| GET | `/api/projects/{id}` | Projeto com o conteúdo | — | 200; 404 `RS000201` |
| PUT | `/api/projects/{id}` | Grava o projeto inteiro | name, folderId, content, version | 200 com a nova versão; 404 `RS000201`; 409 `RS000202` versão desatualizada; 413 `RS000203` |
| DELETE | `/api/projects/{id}` | Exclui o projeto | — | 204; 404 `RS000201` |
| POST | `/api/projects/{id}/duplicate` | Cria uma cópia | — | 201; 404 `RS000201` |
| GET | `/api/projects/{id}/share` | Estado do link só leitura (token ou nada) | — | 200; 404 `RS000201` |
| POST | `/api/projects/{id}/share` | Liga o link (se já estiver ligado, devolve o mesmo) | — | 200 com token; 404 `RS000201` |
| DELETE | `/api/projects/{id}/share` | Desliga o link; o token antigo para de funcionar | — | 204; 404 `RS000201` |
| GET | `/api/public/projects/{token}` | RFC compartilhada, **sem login** (nome, data e conteúdo; sem ids) | — | 200; 404 `RS000204` |
| GET | `/api/projects/{id}/versions` | Histórico (sem o conteúdo), mais recente primeiro | — | 200; 404 `RS000201` |
| GET | `/api/projects/{id}/versions/{versionId}` | Uma versão com o conteúdo | — | 200; 404 `RS000201`, `RS000205` |
| POST | `/api/projects/{id}/versions` | Salva uma versão nomeada do estado atual | label (opcional) | 201; 404 `RS000201` |
| POST | `/api/projects/{id}/versions/{versionId}/restore` | Restaura; o estado atual vira a versão "Antes de restaurar" | version | 200 com o projeto; 404 `RS000201`, `RS000205`; 409 `RS000202` |
| GET | `/api/tokens` | Tokens de acesso da pessoa (sem o valor) | — | 200; 403 `RS000006` se chamado com token |
| POST | `/api/tokens` | Cria um token de acesso (o valor aparece só nesta resposta) | name | 201; 400 `RS000001`; 403 `RS000006` |
| DELETE | `/api/tokens/{id}` | Apaga o token; ele para de funcionar na hora | — | 204; 404 `RS000007`; 403 `RS000006` |
| GET | `/api/templates` | Lista os modelos (aberta) | — | 200 |
| POST | `/api/projects/from-template/{key}` | Cria projeto a partir de um modelo | folderId (opcional) | 201; 404 `RS000301` |

Todas as rotas, menos as marcadas como abertas e `/actuator/health`, exigem `Authorization: Bearer <token>`; sem ele, 401 `RS000002`. O token pode ser o JWT do login ou um token de acesso pessoal (`rfcs_…`, usado pelo servidor MCP); com o token pessoal, excluir projeto, ligar ou desligar o link público e gerenciar tokens respondem 403 `RS000006`.

### Banco de dados

```mermaid
erDiagram
  users {
    UUID id PK
    VARCHAR name
    VARCHAR email UK
    VARCHAR password_hash
    TIMESTAMPTZ created_at
  }
  folders {
    UUID id PK
    UUID owner_id FK
    VARCHAR name
    TIMESTAMPTZ created_at
  }
  projects {
    UUID id PK
    UUID owner_id FK
    UUID folder_id FK
    VARCHAR name
    JSONB content
    BIGINT version
    TIMESTAMPTZ created_at
    TIMESTAMPTZ updated_at
  }
  users ||--o{ folders : "owner_id"
  users ||--o{ projects : "owner_id"
  folders |o--o{ projects : "folder_id"
```

- Apagar uma conta apaga as pastas e os projetos dela (`ON DELETE CASCADE`).
- Apagar uma pasta não apaga os projetos: eles ficam sem pasta (`ON DELETE SET NULL`).
- `content` tem `CHECK (jsonb_typeof(content) = 'object')`.
- Migrações versionadas com Flyway em `backend/src/main/resources/db/migration`.

### Fluxos

#### Salvar um projeto — caminho feliz

```mermaid
sequenceDiagram
  participant N as Navegador
  participant A as API
  participant D as Banco
  N->>N: edição local + espera 800 ms sem digitar
  N->>A: PUT /api/projects/{id} {content, version: 7}
  A->>D: SELECT project por id e owner_id
  D-->>A: projeto na versão 7
  A->>D: UPDATE … SET version = 8 WHERE version = 7
  A-->>N: 200 {version: 8}
  N->>N: guarda a versão 8 para a próxima gravação
```

#### Salvar um projeto — outra aba gravou antes

```mermaid
sequenceDiagram
  participant N as Aba 1
  participant A as API
  participant D as Banco
  Note over N: leu a versão 7; a aba 2 já gravou a 8
  N->>A: PUT /api/projects/{id} {version: 7}
  A->>D: SELECT project
  D-->>A: versão 8
  A-->>N: 409 RS000202 {currentVersion: 8}
  N->>N: mostra o aviso: carregar a versão salva ou gravar por cima
```

1. A comparação da versão acontece no serviço antes de gravar; o `@Version` do JPA cobre a corrida que sobra entre a leitura e o `UPDATE` (as duas gravações concorrentes viram um 409 para a segunda).
2. Nada é gravado na resposta 409. Quem decide o que fazer é a pessoa, com o aviso na tela.

### Catálogo de erros

| Código | HTTP | Mensagem |
|---|---|---|
| `RS000001` | 400 | Corpo ou parâmetro fora do formato (com `details` por campo) |
| `RS000002` | 401 | Faça login para continuar |
| `RS000003` | 401 | E-mail ou senha incorretos |
| `RS000004` | 409 | Este e-mail já tem uma conta |
| `RS000005` | 403 | O cadastro de novas contas está desativado nesta instalação |
| `RS000006` | 403 | Esta ação não é permitida com token de acesso: use o login no navegador |
| `RS000007` | 404 | Token inexistente |
| `RS000101` | 404 | Pasta inexistente |
| `RS000201` | 404 | Projeto inexistente |
| `RS000202` | 409 | O projeto foi alterado em outro lugar (com `extra.currentVersion`) |
| `RS000203` | 413 | O projeto passou do tamanho máximo |
| `RS000204` | 404 | Link inexistente ou desligado |
| `RS000205` | 404 | Versão inexistente |
| `RS000301` | 404 | Modelo inexistente |
| `RS000999` | 500 | Erro inesperado |

Formato da resposta de erro:

```json
{
  "code": "RS000202",
  "message": "O projeto foi alterado em outro lugar",
  "extra": { "currentVersion": 8 }
}
```

## Principal desafio

**Qual é:** salvar sozinho, sem botão, sem nunca apagar em silêncio o trabalho feito em outra aba ou dispositivo.

**Por que é difícil:** salvamento automático grava o documento inteiro várias vezes por minuto. Com duas abas abertas, a que grava por último apagaria as mudanças da outra — e ninguém perceberia até procurar o que sumiu.

**Como o desenho resolve:** cada gravação leva a versão que o navegador leu. O servidor só aceita se ela for a atual e devolve a nova; se não for, responde 409 sem gravar. O navegador para de salvar e mostra as duas saídas possíveis. O conflito vira uma decisão visível, em vez de uma perda invisível.

## Próximos passos

- Limite de tentativas de login por IP
- Compartilhar projeto (leitura) por link
- Histórico de versões do projeto
- Mais modelos de exemplo e tradução da interface
- Exportar o projeto como OpenAPI
