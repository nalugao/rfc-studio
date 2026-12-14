# Como contribuir

Obrigada pelo interesse! Toda ajuda é bem-vinda: relatar um bug, sugerir uma ideia, melhorar a documentação, traduzir a interface ou mandar código.

## Antes de começar

- Procure nas [issues](https://github.com/nalugao/rfc-studio/issues) se o assunto já existe.
- Para mudanças grandes, abra uma issue antes descrevendo a ideia — de preferência no formato do próprio RFC Studio: problema, solução macro e o que muda nas rotas, no banco e nos erros.

## Rodando localmente

Veja a seção **Para desenvolver** no [README](README.md). Em resumo: `docker compose up db`, `mvn spring-boot:run` no `backend/` e `npm run dev` no `frontend/`.

## Padrões do projeto

- **Backend:** pacotes por funcionalidade (`auth`, `folder`, `project`…). Erros de regra de negócio usam `ApiException` com um código de `ApiErrorCode` — um código novo entra também no catálogo de `docs/rfc.md`. Mudança de banco é sempre uma migração Flyway nova (`V2__…sql`); nunca edite uma migração que já existe.
- **Frontend:** regra de negócio em `src/lib/` como função pura, com teste em `lib.test.js`; componentes só desenham e chamam `edit()`. CSS puro com as variáveis de `global.css`, sem bibliotecas de UI.
- **Textos da interface** em português do Brasil, frases curtas, no infinitivo ou no imperativo.
- **Commits** no estilo [Conventional Commits](https://www.conventionalcommits.org/pt-br/): `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`.

## Pull requests

1. Crie um branch a partir da `main`.
2. Rode os testes: `mvn test` no `backend/` e `npm test` no `frontend/`.
3. Descreva o que mudou e por quê; se mexeu na interface, um print ajuda muito.

O CI roda os testes do backend (com PostgreSQL), os do frontend e o build da imagem Docker em cada pull request.
