import { test } from 'node:test'
import assert from 'node:assert/strict'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { buildServer } from '../tools.js'

/** API falsa em memória, com a mesma trava de versão do backend. */
function fakeApi() {
  const db = new Map()
  let n = 0
  const conflict = { once: false }
  const err = (code, message) => Object.assign(new Error(message), { code })
  return {
    base: 'http://app', conflict, db,
    projects: async () => [...db.values()].map(({ id, name, folderId, version, updatedAt }) => ({ id, name, folderId, version, updatedAt })),
    folders: async () => [{ id: 'f1', name: 'Bootcamp' }],
    project: async (id) => structuredClone(db.get(id) || (() => { throw err('RS000201', 'Projeto inexistente') })()),
    create: async ({ name, folderId }) => { const p = { id: `00000000-0000-0000-0000-00000000000${++n}`, name, folderId, version: 0, updatedAt: new Date().toISOString(), content: {} }; db.set(p.id, p); return structuredClone(p) },
    save: async (id, body) => {
      const p = db.get(id)
      if (conflict.once) { conflict.once = false; p.version++; throw err('RS000202', 'conflito') }
      if (p.version !== body.version) throw err('RS000202', 'conflito')
      Object.assign(p, { name: body.name, folderId: body.folderId, content: structuredClone(body.content), version: p.version + 1 })
      return structuredClone(p)
    },
    saveVersion: async () => ({}),
  }
}

async function connect(api) {
  const server = buildServer(McpServer, api)
  const [a, b] = InMemoryTransport.createLinkedPair()
  await server.connect(a)
  const client = new Client({ name: 'teste', version: '1' })
  await client.connect(b)
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args })
    return { text: r.content.map((x) => x.text).join(''), error: !!r.isError }
  }
  return { client, call }
}

test('lista as ferramentas com instruções', async () => {
  const { client } = await connect(fakeApi())
  const { tools } = await client.listTools()
  const names = tools.map((t) => t.name)
  for (const n of ['listar_projetos', 'abrir_projeto', 'criar_projeto', 'editar_contexto', 'salvar_tabela', 'criar_relacao', 'salvar_regra', 'remover_regra', 'salvar_endpoint', 'salvar_fluxo', 'ver_pendencias', 'exportar', 'salvar_versao']) assert.ok(names.includes(n), n)
  assert.ok(!names.some((n) => /excluir_projeto|apagar_projeto/.test(n)), 'não existe ferramenta de excluir projeto')
  assert.match(client.getInstructions(), /por NOME/)
})

test('monta uma RFC pelas ferramentas e acha o projeto pelo nome', async () => {
  const api = fakeApi()
  const { call } = await connect(api)
  assert.match((await call('criar_projeto', { name: 'Biblioteca', folder: 'Bootcamp' })).text, /criado/)
  assert.match((await call('editar_contexto', { project: 'bibli', problem: 'Empréstimo de livros', stack: 'Java / Spring Boot' })).text, /Contexto atualizado/)
  await call('salvar_tabela', { project: 'Biblioteca', table: 'book', columns: [{ name: 'id', type: 'BIGSERIAL', pk: true }, { name: 'title', type: 'VARCHAR(200)', notNull: true }] })
  await call('salvar_tabela', { project: 'Biblioteca', table: 'loan', columns: [{ name: 'id', type: 'BIGSERIAL', pk: true }, { name: 'due_at', type: 'DATE', notNull: true }] })
  assert.match((await call('criar_relacao', { project: 'Biblioteca', parent: 'book', child: 'loan', type: '1:N' })).text, /loan\.book_id → book\.id/)
  await call('salvar_erro', { project: 'Biblioteca', http: '404', title: 'Livro inexistente' })
  const ep = await call('salvar_endpoint', { project: 'Biblioteca', method: 'POST', path: '/loans', does: 'Empresta', tables: [{ table: 'book', access: 'read' }, { table: 'loan', access: 'write' }], outputs: [{ status: '201' }, { errorCode: 'ERR000001' }] })
  assert.equal(ep.error, false, ep.text)
  const resumo = JSON.parse((await call('abrir_projeto', { project: 'Biblioteca' })).text)
  assert.equal(resumo.context.stack, 'Java / Spring Boot')
  assert.deepEqual(resumo.database.relations, ['loan(book_id) → book(id) N:1'])
  assert.match((await call('exportar', { project: 'Biblioteca', format: 'sql' })).text, /REFERENCES book \(id\)/)
  assert.match((await call('exportar', { project: 'Biblioteca', format: 'openapi' })).text, /"\/loans":/)
  assert.match((await call('ver_pendencias', { project: 'Biblioteca' })).text, /fluxo/i)
})

test('erros voltam como resultado de erro, com o que existe', async () => {
  const { call } = await connect(fakeApi())
  await call('criar_projeto', { name: 'X' })
  const r = await call('criar_relacao', { project: 'X', parent: 'a', child: 'b' })
  assert.equal(r.error, true)
  assert.match(r.text, /Tabela "a" não existe/)
  assert.match((await call('abrir_projeto', { project: 'nada' })).text, /Nenhum projeto com "nada"/)
})

test('se alguém gravou no meio, lê de novo e grava sem perder nada', async () => {
  const api = fakeApi()
  const { call } = await connect(api)
  await call('criar_projeto', { name: 'Y' })
  api.conflict.once = true
  const r = await call('salvar_tabela', { project: 'Y', table: 't', columns: [{ name: 'id', type: 'INT', pk: true }] })
  assert.equal(r.error, false, r.text)
  assert.equal([...api.db.values()][0].content.schema.tables.length, 1)
})
