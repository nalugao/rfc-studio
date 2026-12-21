# RFC Studio

> **Documentação completa** — como usar cada aba, contribuir e hospedar — na página `/docs` do próprio app (sem login).

**Organize o projeto antes do código.** Cada projeto segue a lógica de uma RFC: entender o problema, desenhar a solução, detalhar banco de dados, rotas, fluxos e erros — e no fim o documento se monta sozinho, pronto para revisão.

[![CI](https://github.com/nalugao/rfc-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/nalugao/rfc-studio/actions/workflows/ci.yml)
![Java 21](https://img.shields.io/badge/Java-21-06222e) ![Spring Boot 3](https://img.shields.io/badge/Spring%20Boot-3.5-06222e) ![React 19](https://img.shields.io/badge/React-19-06222e) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-06222e) ![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-ff2e7e)

![Canvas do banco de dados com tabelas e relacionamentos](docs/images/banco.png)

## O que dá para fazer

Projetos ficam organizados em **pastas**. Cada projeto tem seis abas, na ordem de uma RFC:

| Aba | Para quê |
|---|---|
| **Contexto** | Problema, garantias (e o que acontece se falharem), fora do escopo, solução macro, alternativas descartadas e principal desafio. |
| **Banco de dados** | Canvas com tabelas arrastáveis, zoom, edição de nome e tipo direto no card, relacionamentos 1:1, 1:N, N:1 e N:N (com tabela intermediária automática), chaves compostas (PK, FK e UNIQUE de várias colunas, com aviso e correção de FK incompleta), índices, notação pé de galinha, SQL para PostgreSQL/MySQL/SQLite, importação de `CREATE TABLE` e exportação em Mermaid. Aba **Código**: migração Flyway (`V1__init.sql`) e entidades JPA + repositories para Spring Boot (`@EmbeddedId` para PK composta, opção com Lombok), em .zip. |
| **Endpoints** | Método, caminho, responsabilidade, entrada e cada saída possível (status + erro do catálogo + quando). Cada rota diz quais tabelas lê e grava. Exporta **OpenAPI 3** (validado), com os erros do catálogo como exemplos. |
| **Fluxos** | Diagramas de sequência: participantes, chamadas, respostas, notas e blocos `opt`/`alt`/`loop`, com explicação passo a passo. |
| **Erros** | Catálogo de erros com códigos automáticos, formato da resposta e onde cada erro é usado. |
| **Documento RFC** | A RFC completa montada a partir das abas, uma lista de pendências antes do código e exportação em Markdown (com os diagramas em Mermaid, que o GitHub renderiza) e em **PDF**. **Compartilhar por link** só leitura, sem conta, que dá para desligar a qualquer momento. **Histórico de versões**: automáticas a cada sessão de edição e nomeadas, com ver e restaurar. |
| **Pelo Claude (MCP)** | O Claude Code lê e edita seus projetos: “crie a RFC de um sistema de biblioteca”. Token de acesso pessoal em *Conectar ao Claude* e servidor em [`mcp/`](mcp/README.md). |

Tudo salva sozinho. Se o mesmo projeto for alterado em outra aba ou dispositivo, o app avisa em vez de sobrescrever (trava otimista com número de versão). `Ctrl+Z` desfaz.

| Fluxos | Endpoints |
|---|---|
| ![Diagrama de sequência](docs/images/fluxos.png) | ![Lista de endpoints](docs/images/endpoints.png) |

## Como rodar

### Com Docker (o jeito mais rápido)

```bash
git clone https://github.com/nalugao/rfc-studio.git
cd rfc-studio
docker compose up --build
```

Abra <http://localhost:8080>, crie sua conta e comece pelo modelo de exemplo (**+ Projeto → Modelo**).

### Para desenvolver

Requisitos: Java 21, Maven 3.9+, Node 22+ e Docker (só para o PostgreSQL).

```bash
docker compose up db            # PostgreSQL em localhost:5432 (cria também o banco de testes)

cd backend
mvn spring-boot:run             # API em http://localhost:8080

cd frontend                     # em outro terminal
npm install
npm run dev                     # app em http://localhost:5173 (o Vite repassa /api para a 8080)
```

Testes:

```bash
cd backend && mvn test          # integração com PostgreSQL de verdade (o jsonb não existe no H2)
cd frontend && npm test         # regras puras: SQL, relacionamentos, fluxos, pendências, Markdown
cd mcp && npm install && npm test   # servidor MCP
```

## Arquitetura

```mermaid
flowchart LR
  B[Navegador<br/>React + Vite] -- "JSON + Bearer JWT" --> A[Spring Boot 3<br/>API REST]
  A -- "JPA + Flyway" --> D[(PostgreSQL<br/>users · folders · projects.content jsonb)]
```

- **Backend** (`backend/`): Java 21, Spring Boot 3.5, Spring Security com JWT (HS256, `spring-boot-starter-oauth2-resource-server`), JPA/Hibernate, Flyway, PostgreSQL. Erros seguem um catálogo próprio (`RS000001`…) no formato `{ "code", "message" }`.
- **Frontend** (`frontend/`): React 19, React Router, CSS puro com variáveis (claro e escuro). As regras ficam em `src/lib/` como funções puras e testadas; os componentes só desenham.
- **Conteúdo do projeto em `jsonb`**: metadados (dono, pasta, nome, versão) são colunas; o conteúdo da RFC é um documento. O motivo está em [docs/adr/0001-conteudo-em-jsonb.md](docs/adr/0001-conteudo-em-jsonb.md).
- Em produção, um único container: o Spring Boot serve a API e o build do React.

A própria RFC do RFC Studio — feita no formato que ele ensina — está em [docs/rfc.md](docs/rfc.md).

## Publicar na internet

Passo a passo com **Render** (app) + **Neon** (PostgreSQL), ambos com plano gratuito, em [docs/deploy.md](docs/deploy.md). Qualquer serviço que rode um container Docker e um PostgreSQL também funciona.

Variáveis de ambiente:

| Variável | Para quê | Padrão |
|---|---|---|
| `DATABASE_URL` | URL JDBC do PostgreSQL | `jdbc:postgresql://localhost:5432/rfcstudio` |
| `DATABASE_USERNAME` / `DATABASE_PASSWORD` | Credenciais do banco | `rfcstudio` / `rfcstudio` |
| `APP_JWT_SECRET` | Segredo dos tokens (mínimo 32 caracteres) | valor de desenvolvimento — **troque em produção** |
| `APP_JWT_TTL` | Validade do login | `7d` |
| `APP_REGISTRATION_ENABLED` | Permite criar contas novas | `true` |
| `APP_MAX_PROJECT_BYTES` | Tamanho máximo de um projeto | `2000000` |
| `APP_VERSION_INTERVAL` | Intervalo mínimo entre versões automáticas do histórico | `10m` |
| `APP_CORS_ORIGINS` | Origens extras no CORS (só para desenvolvimento) | vazio |
| `PORT` | Porta HTTP | `8080` |

## Contribuindo

Sugestões, issues e pull requests são bem-vindos — veja [CONTRIBUTING.md](CONTRIBUTING.md). Ideias no radar estão no [roadmap da RFC](docs/rfc.md#próximos-passos).

## Licença

[MIT](LICENSE). Feito por [Natalia](https://github.com/nalugao).

---

### In English

RFC Studio helps you plan a backend project before writing code, following the structure of an RFC: context, database schema (visual ER editor with SQL export), endpoints, sequence-diagram flows and an error catalog — then it assembles the full RFC document and exports it as Markdown. Spring Boot 3 + PostgreSQL + React. Run it with `docker compose up --build` and open <http://localhost:8080>. The UI is in Brazilian Portuguese; contributions for translations are welcome.
