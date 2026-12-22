import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normContent } from '../../frontend/src/lib/model.js'
import { genSQL, relations } from '../../frontend/src/lib/schema.js'
import { checks } from '../../frontend/src/lib/checks.js'
import * as ops from '../ops.js'

const base = () => {
  const c = normContent({})
  ops.saveTable(c, { name: 'order_item', columns: [{ name: 'order_id', type: 'BIGINT', pk: true }, { name: 'line_no', type: 'INT', pk: true }, { name: 'qty', type: 'INT', notNull: true }] })
  ops.saveTable(c, { name: 'shipment', columns: [{ name: 'id', type: 'BIGSERIAL', pk: true, autoIncrement: true }] })
  return c
}

test('tabelas por nome, com colunas parciais, renomear e remover', () => {
  const c = base()
  const t = ops.table(c, 'ORDER_ITEM')
  assert.deepEqual(t.cols.map((x) => x.name), ['order_id', 'line_no', 'qty'])
  assert.equal(t.cols[0].nn, true, 'PK liga NOT NULL')
  ops.saveTable(c, { name: 'order_item', columns: [{ name: 'quantity', from: 'qty' }, { name: 'note', type: 'text' }], removeColumns: [] })
  assert.deepEqual(t.cols.map((x) => x.name), ['order_id', 'line_no', 'quantity', 'note'])
  assert.equal(t.cols[3].type, 'TEXT')
  ops.saveTable(c, { name: 'order_item', removeColumns: ['note'] })
  assert.equal(t.cols.length, 3)
  assert.notEqual(c.schema.tables[1].x, c.schema.tables[0].x, 'tabelas novas não ficam uma em cima da outra')
})

test('relação com PK composta cria FK de duas colunas; nomes próprios reaproveitam colunas', () => {
  const c = base()
  const msg = ops.addRelation(c, { parent: 'order_item', child: 'shipment', type: '1:N', childColumns: ['oi_order', 'oi_line'] })
  assert.match(msg, /shipment\.\(oi_order, oi_line\) → order_item\.\(order_id, line_no\)/)
  assert.equal(relations(c.schema).length, 1)
  assert.match(genSQL(c.schema), /FOREIGN KEY \(oi_order, oi_line\) REFERENCES order_item \(order_id, line_no\)/)
  assert.throws(() => ops.addRelation(c, { parent: 'order_item', child: 'shipment', childColumns: ['oi_order', 'oi_line'] }), /Já existe uma FK/)
  assert.throws(() => ops.addRelation(c, { parent: 'order_item', child: 'shipment', childColumns: ['x'] }), /2 coluna/)
  ops.removeRelation(c, { child: 'shipment', column: 'oi_line' })
  assert.equal(relations(c.schema).length, 0)
})

test('N:N cria a tabela intermediária', () => {
  const c = normContent({})
  ops.saveTable(c, { name: 'book', columns: [{ name: 'id', type: 'BIGSERIAL', pk: true }] })
  ops.saveTable(c, { name: 'author', columns: [{ name: 'id', type: 'BIGSERIAL', pk: true }] })
  ops.addRelation(c, { parent: 'book', child: 'author', type: 'N:N' })
  assert.equal(c.schema.tables.length, 3)
  assert.equal(c.schema.tables[2].jn, true)
})

test('erros, endpoints com tabelas e saídas, fluxos e resumo', () => {
  const c = base()
  c.errPrefix = 'SHP'
  assert.match(ops.saveError(c, { http: '404', title: 'Item inexistente' }), /SHP000001/)
  assert.throws(() => ops.saveEndpoint(c, { method: 'POST', path: '/shipments', outputs: [{ status: '409', errorCode: 'SHP999' }] }), /não está no catálogo/)
  ops.saveEndpoint(c, { method: 'post', path: '/shipments', does: 'Despacha um item', tables: [{ table: 'order_item', access: 'read' }, { table: 'shipment', access: 'write' }], outputs: [{ status: '201', when: 'criado' }, { errorCode: 'SHP000001', when: 'item não existe' }] })
  const e = ops.endpoint(c, 'POST /shipments')
  assert.equal(e.outs[1].status, '404', 'status vem do erro do catálogo')
  ops.saveFlow(c, { name: 'Despachar', kind: 'feliz', endpoint: 'POST /shipments', steps: [{ kind: 'call', from: 'Cliente', to: 'API', text: 'POST /shipments' }, { kind: 'alt', text: 'item existe' }, { kind: 'return', from: 'API', to: 'Cliente', text: '201' }, { kind: 'else' }, { kind: 'return', from: 'API', to: 'Cliente', text: '404' }, { kind: 'end' }] })
  const f = c.flows[0]
  assert.deepEqual(f.parts.map((p) => p.name), ['Cliente', 'API'])
  assert.equal(f.ep, e.id)
  const s = ops.summary('Teste', c)
  assert.deepEqual(s.endpoints[0].tables, ['order_item: read', 'shipment: write'])
  assert.deepEqual(s.database.tables[0].primaryKey, ['order_id', 'line_no'])
  assert.ok(s.flows[0].steps[0].startsWith('msg Cliente → API'))
  assert.ok(checks(c).length > 0)
  ops.removeError(c, 'SHP000001')
  assert.equal(e.outs[1].err, '')
})

test('mensagens de erro dizem o que existe', () => {
  const c = base()
  assert.throws(() => ops.table(c, 'pedidos'), /Tabelas: order_item, shipment/)
  assert.throws(() => ops.endpoint(c, 'pedidos'), /MÉTODO \/caminho/)
  assert.throws(() => ops.updateContext(c, {}), /Nada para mudar/)
})

test('valores permitidos e regras CHECK por nome', () => {
  const c = normContent({})
  ops.saveTable(c, { name: 'suspect', columns: [{ name: 'id', type: 'BIGSERIAL', pk: true }, { name: 'name', type: 'VARCHAR(150)' }, { name: 'description', type: 'TEXT' }, { name: 'identification_status', type: 'VARCHAR(20)', notNull: true, allowedValues: ['UNIDENTIFIED', 'IDENTIFIED', 'UNIDENTIFIED'] }] })
  assert.match(ops.saveCheck(c, { table: 'suspect', expression: 'name IS NOT NULL OR description IS NOT NULL' }), /ck_suspect_1/)
  assert.throws(() => ops.saveCheck(c, { table: 'suspect', expression: '1=1; drop table x' }), /ponto e vírgula/)
  const sql = genSQL(c.schema)
  assert.match(sql, /CHECK \(identification_status IN \('UNIDENTIFIED', 'IDENTIFIED'\)\)/)
  assert.match(sql, /CONSTRAINT ck_suspect_1 CHECK \(name IS NOT NULL OR description IS NOT NULL\)/)
  const s = ops.summary('x', c)
  assert.deepEqual(s.database.tables[0].checks, ['ck_suspect_1: name IS NOT NULL OR description IS NOT NULL'])
  assert.ok(s.database.tables[0].columns[3].endsWith('IN (UNIDENTIFIED, IDENTIFIED)'))
  ops.removeCheck(c, { table: 'suspect', name: 'ck_suspect_1' })
  assert.equal(c.schema.tables[0].checks.length, 0)
})
