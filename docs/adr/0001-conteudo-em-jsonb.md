# ADR 0001 — Conteúdo do projeto como documento `jsonb`

**Status:** aceita · **Data:** 14/12/2026

## Contexto

Um projeto tem contexto, garantias, alternativas, tabelas com colunas e relacionamentos, endpoints com saídas, erros e fluxos com participantes e passos. Os itens se referenciam por id (uma saída aponta para um erro, um fluxo para um endpoint, uma FK para uma coluna).

Na interface, o projeto é sempre carregado inteiro, editado localmente e gravado inteiro com salvamento automático. Não existe consulta que precise cruzar projetos (por exemplo, "todos os endpoints DELETE de todo mundo").

## Decisão

Metadados viram colunas em `projects` (dono, pasta, nome, `version`, datas). O conteúdo da RFC fica num documento JSON na coluna `content` (`jsonb`), com `schemaVersion` para migrar o formato no futuro.

O backend valida o envelope (é um objeto, cabe no tamanho máximo, pertence ao dono, a versão bate) e não interpreta o conteúdo; quem normaliza o formato é o frontend (`frontend/src/lib/model.js`).

## Consequências

- Uma rota de leitura e uma de gravação servem o editor inteiro; a trava otimista fica em um único número de versão.
- Importar e exportar projetos é copiar o documento.
- Mudanças no formato do conteúdo não exigem migração de banco — mas exigem cuidado: `normContent` precisa aceitar documentos antigos.
- Consultas dentro do conteúdo (ex.: buscar texto em todos os projetos de uma pessoa) ficam possíveis com operadores `jsonb`, mas sem a ajuda de chaves estrangeiras e constraints por item.
- Se um dia houver edição colaborativa em tempo real, o documento inteiro deixa de ser a unidade certa de gravação; aí vale rever esta decisão (operações por item ou CRDT).
