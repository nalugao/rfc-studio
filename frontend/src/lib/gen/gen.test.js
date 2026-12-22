import { describe, expect, it } from 'vitest'
import { normContent } from '../model.js'
import { applyRelation, newColumn } from '../schema.js'
import { genOpenApi, openapiPath } from './openapi.js'
import { genSpring, javaType } from './spring.js'
import { crc32, makeZip } from '../zip.js'

const content = () => normContent({
  rfc: { version: '1.2', problem: 'Reservar salas.' },
  authNote: 'Toda rota com token responde RSV000001 quando ele falta.',
  errFormat: '{\n  "code": "RSV000000",\n  "message": "texto",\n  "details": []\n}',
  errors: [{ id: 'x1', code: 'RSV000001', http: '401', title: 'Token ausente' }, { id: 'x2', code: 'RSV000002', http: '404', title: 'Sala não encontrada' }, { id: 'x3', code: 'RSV000003', http: '404', title: 'Reserva não encontrada' }],
  endpoints: [
    { id: 'e1', method: 'GET', path: '/rooms/:id', does: 'Busca uma sala', auth: 'token', outs: [{ status: '200', when: 'achou' }, { status: '404', err: 'x2' }, { status: '404', err: 'x3' }] },
    { id: 'e2', method: 'POST', path: '/login', does: 'Entra', auth: 'open', input: 'email e senha', outs: [{ status: '200' }] },
  ],
})

describe('OpenAPI', () => {
  it('converte caminhos com :param', () => expect(openapiPath('/rooms/:id/bookings/{bid}')).toEqual({ path: '/rooms/{id}/bookings/{bid}', params: ['id', 'bid'] }))
  it('gera rotas, erros do catálogo e segurança', () => {
    const y = genOpenApi('Reservas', content())
    expect(y).toContain('openapi: "3.0.3"')
    expect(y).toContain('"/rooms/{id}":')
    expect(y).toContain('RSV000002:')
    expect(y).toContain('RSV000003:')
    expect(y).toContain('"401":') // regra geral entra nas rotas com token
    expect(y).toContain('bearerAuth:')
    expect(y).toMatch(/post:\n(?:.*\n)*?\s+security: \[\]/)
    expect(y).toContain('details:') // formato de erro do projeto
  })
})

describe('Spring', () => {
  it('mapeia tipos', () => {
    expect(javaType('BIGSERIAL')).toBe('Long')
    expect(javaType('VARCHAR(100)')).toBe('String')
    expect(javaType('NUMERIC(15,2)')).toBe('BigDecimal')
    expect(javaType('TIMESTAMPTZ')).toBe('OffsetDateTime')
  })
  it('PK composta vira @EmbeddedId e FK composta vira @JoinColumns', () => {
    const item = { id: 't1', name: 'order_item', x: 0, y: 0, keys: [], cols: [newColumn('order_id', 'BIGINT', { pk: true, nn: true }), newColumn('line_no', 'INT', { pk: true, nn: true })] }
    const ship = { id: 't2', name: 'shipments', x: 0, y: 0, keys: [], cols: [newColumn('id', 'BIGSERIAL', { pk: true, nn: true, ai: true }), newColumn('note', 'VARCHAR(80)')] }
    const s = { dialect: 'pg', fkIdx: true, tables: [item, ship] }
    applyRelation(s, { mode: 'new', a: 't1', b: 't2', type: '1N', req: true, del: 'NO ACTION' })
    const files = genSpring(s, { pkg: 'com.x' })
    const byName = (n) => files.find((f) => f.path.endsWith('/' + n)).text
    expect(files.map((f) => f.path.split('/').pop())).toEqual(['OrderItem.java', 'OrderItemId.java', 'OrderItemRepository.java', 'Shipment.java', 'ShipmentRepository.java'])
    expect(byName('OrderItem.java')).toContain('@EmbeddedId')
    expect(byName('OrderItemId.java')).toContain('implements Serializable')
    expect(byName('OrderItemRepository.java')).toContain('JpaRepository<OrderItem, OrderItemId>')
    expect(byName('Shipment.java')).toContain('@JoinColumns({')
    expect(byName('Shipment.java')).toContain('@GeneratedValue(strategy = GenerationType.IDENTITY)')
    expect(byName('Shipment.java')).toContain('@Column(name = "note", length = 80)')
  })
})

describe('zip', () => {
  it('crc32 conhecido e assinaturas', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
    const z = makeZip([{ path: 'a.txt', text: 'oi' }])
    expect([...z.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])
  })
})

import { checks } from '../checks.js'
import { nextOp, pruneTableRefs, tablesText, usesOfTable } from '../usage.js'
describe('endpoints ↔ tabelas', () => {
  const c = () => normContent({
    schema: { tables: [{ id: 'a', name: 'room', cols: [{ id: 'a1', name: 'id', type: 'INT', pk: true }] }, { id: 'b', name: 'booking', cols: [{ id: 'b1', name: 'id', type: 'INT', pk: true }] }] },
    endpoints: [{ id: 'e1', method: 'POST', path: '/bookings', does: 'x', outs: [{ status: '201' }], tables: [{ t: 'a', op: 'r' }, { t: 'b', op: 'rw' }] }, { id: 'e2', method: 'GET', path: '/x', does: 'y', outs: [{ status: '200' }] }],
  })
  it('ciclo e texto', () => {
    expect([nextOp(''), nextOp('r'), nextOp('w'), nextOp('rw')]).toEqual(['r', 'w', 'rw', ''])
    expect(tablesText(c(), c().endpoints[0])).toBe('Lê: room, booking · Grava: booking')
    expect(usesOfTable(c(), 'b')).toHaveLength(1)
  })
  it('pendência de tabela sem rota só depois de começar a ligar', () => {
    const x = c()
    expect(checks(x).some((p) => p.msg.includes('não é usada'))).toBe(false)
    x.endpoints[0].tables = [{ t: 'a', op: 'r' }]
    expect(checks(x).some((p) => p.msg === 'Tabela booking não é usada por nenhuma rota')).toBe(true)
    x.endpoints[1].tables = [] ; x.schema.tables = x.schema.tables.filter((t) => t.id !== 'a')
    expect(checks(x).some((p) => p.msg.includes('não existe mais'))).toBe(true)
    pruneTableRefs(x)
    expect(x.endpoints[0].tables).toEqual([])
  })
})

import { TABLE_W, autoLayout, duplicateTable, fitWidth, relationPath, tableHeight, tableWidth } from '../schema.js'
describe('largura e duplicar tabela', () => {
  const mk = () => normContent({ schema: { tables: [
    { id: 'a', name: 'room', x: 40, y: 40, cols: [{ id: 'a1', name: 'id', type: 'BIGINT', pk: true }, { id: 'a2', name: 'parent_id', type: 'BIGINT', ref: { t: 'a', c: 'a1' } }], keys: [{ id: 'k', kind: 'uq', cols: [{ c: 'a2' }] }] },
    { id: 'b', name: 'booking', x: 400, y: 40, w: 420, cols: [{ id: 'b1', name: 'id', type: 'BIGINT', pk: true }, { id: 'b2', name: 'room_id', type: 'BIGINT', ref: { t: 'a', c: 'a1' } }] },
  ] } })
  it('largura padrão, ajustada e limites', () => {
    const c = mk()
    expect(tableWidth(c.schema.tables[0])).toBe(TABLE_W)
    expect(tableWidth(c.schema.tables[1])).toBe(420)
    expect(normContent({ schema: { tables: [{ id: 'x', name: 'x', w: 99999, cols: [] }] } }).schema.tables[0].w).toBeUndefined()
  })
  it('ajustar ao conteúdo cresce com nomes longos', () => {
    const t = { name: 't', cols: [{ name: 'id', type: 'INT', pk: true }] }
    const long = { name: 't', cols: [{ name: 'data_de_confirmacao_do_pagamento_pelo_banco', type: 'TIMESTAMPTZ', nn: true }] }
    expect(fitWidth(t)).toBe(220)
    expect(fitWidth(long)).toBeGreaterThan(450)
  })
  it('linhas saem da borda real da tabela', () => {
    const c = mk()
    const rel = { t: c.schema.tables[1], r: c.schema.tables[0], cols: [c.schema.tables[1].cols[1]], rcs: [c.schema.tables[0].cols[0]], one: false, required: false }
    expect(relationPath(rel).x1).toBe(400) // booking está à direita: sai pela esquerda
    rel.t = { ...rel.t, x: -600 }
    expect(relationPath(rel).x1).toBe(-600 + 420)
  })
  it('duplicar: nome único, ids novos, FK para si mesma e chaves remapeadas, lugar livre', () => {
    const c = mk()
    const copy = duplicateTable(c.schema, 'a')
    const again = duplicateTable(c.schema, 'a')
    expect([copy.name, again.name]).toEqual(['room_copia', 'room_copia2'])
    expect(copy.cols[1].ref).toEqual({ t: copy.id, c: copy.cols[0].id })
    expect(copy.keys[0].cols[0].c).toBe(copy.cols[1].id)
    const overlap = (p, q) => p.x < q.x + tableWidth(q) && p.x + tableWidth(p) > q.x && p.y < q.y + tableHeight(q) && p.y + tableHeight(p) > q.y
    expect(c.schema.tables.filter((t) => t !== copy && overlap(copy, t))).toEqual([])
  })
  it('organizar respeita larguras diferentes', () => {
    const c = mk()
    autoLayout(c.schema, 1200)
    const [a, b] = c.schema.tables
    expect(b.x).toBeGreaterThanOrEqual(a.x + tableWidth(a) + 60)
  })
})

import { makeRoom } from '../schema.js'
describe('abrir espaço ao alargar', () => {
  it('empurra as tabelas à direita quando a largura invade a vizinha', () => {
    const c = normContent({ schema: { tables: [
      { id: 'a', name: 'a', x: 40, y: 40, w: 500, cols: [{ id: 'a1', name: 'id', type: 'INT', pk: true }] },
      { id: 'b', name: 'b', x: 390, y: 40, cols: [{ id: 'b1', name: 'id', type: 'INT', pk: true }] },
      { id: 'c', name: 'c', x: 740, y: 400, cols: [{ id: 'c1', name: 'id', type: 'INT', pk: true }] },
      { id: 'd', name: 'd', x: 40, y: 400, cols: [{ id: 'd1', name: 'id', type: 'INT', pk: true }] },
    ] } })
    expect(makeRoom(c.schema, 'a')).toBe(210)
    const [a, b, cc, d] = c.schema.tables
    expect(b.x).toBe(600)
    expect(cc.x).toBe(950) // também anda, para manter o desenho
    expect(d.x).toBe(40) // abaixo e não à direita: fica
    expect(makeRoom(c.schema, 'a')).toBe(0)
  })
})

import { genSQL as gsql, parseSQL as psql, parseInCheck } from '../schema.js'
describe('CHECK: valores permitidos e regras', () => {
  const suspect = () => normContent({ schema: { dialect: 'pg', tables: [{ id: 's', name: 'suspect', cols: [
    { id: 's1', name: 'id', type: 'BIGSERIAL', pk: true },
    { id: 's2', name: 'name', type: 'VARCHAR(150)' },
    { id: 's3', name: 'description', type: 'TEXT' },
    { id: 's4', name: 'identification_status', type: 'VARCHAR(20)', nn: true, def: "'UNIDENTIFIED'", values: ['UNIDENTIFIED', 'IDENTIFIED', 'IDENTIFIED', ' '] },
  ], checks: [{ id: 'k1', name: '', expr: 'name IS NOT NULL OR description IS NOT NULL' }] }] } })

  it('normaliza e gera os dois CHECK no SQL', () => {
    const c = suspect()
    expect(c.schema.tables[0].cols[3].values).toEqual(['UNIDENTIFIED', 'IDENTIFIED'])
    const sql = gsql(c.schema)
    expect(sql).toContain("CONSTRAINT ck_suspect_identification_status CHECK (identification_status IN ('UNIDENTIFIED', 'IDENTIFIED'))")
    expect(sql).toContain('CONSTRAINT ck_suspect_1 CHECK (name IS NOT NULL OR description IS NOT NULL)')
  })

  it('escapa aspas nos valores', () => {
    const c = suspect()
    c.schema.tables[0].cols[3].values = ["D'Ávila"]
    expect(gsql(c.schema)).toContain("IN ('D''Ávila')")
  })

  it('pendência quando o DEFAULT não está na lista', () => {
    const c = suspect()
    expect(checks(c).some((p) => p.msg.includes('DEFAULT'))).toBe(false)
    c.schema.tables[0].cols[3].def = "'MAYBE'"
    expect(checks(c).some((p) => p.msg.includes("o DEFAULT 'MAYBE' não está nos valores permitidos"))).toBe(true)
  })

  it('lê "IN" e o formato do pg_dump', () => {
    expect(parseInCheck("status IN ('A', 'B')")).toEqual({ col: 'status', values: ['A', 'B'] })
    expect(parseInCheck("((status)::text = ANY ((ARRAY['A'::character varying, 'B'::character varying])::text[]))")).toEqual({ col: 'status', values: ['A', 'B'] })
    expect(parseInCheck('name IS NOT NULL OR description IS NOT NULL')).toBe(null)
    expect(parseInCheck("a IN ('x', b)")).toBe(null)
  })

  it('importa CHECK de coluna e de tabela sem confundir NOT NULL', () => {
    const tables = psql(`CREATE TABLE suspect (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(150),
      description TEXT CHECK (description IS NOT NULL OR true),
      identification_status VARCHAR(20) NOT NULL DEFAULT 'UNIDENTIFIED' CHECK (identification_status IN ('UNIDENTIFIED', 'IDENTIFIED')),
      CONSTRAINT ck_nome_ou_descricao CHECK (name IS NOT NULL OR description IS NOT NULL)
    );`)
    const t = tables[0]
    expect(t.cols.map((c) => [c.name, c.nn])).toEqual([['id', true], ['name', false], ['description', false], ['identification_status', true]])
    expect(t.cols[3].values).toEqual(['UNIDENTIFIED', 'IDENTIFIED'])
    expect(t.cols[3].def).toBe("'UNIDENTIFIED'")
    expect(t.checks.map((k) => [k.name, k.expr])).toEqual([['', 'description IS NOT NULL OR true'], ['ck_nome_ou_descricao', 'name IS NOT NULL OR description IS NOT NULL']])
    const again = psql(gsql({ dialect: 'pg', tables }))
    expect(again[0].cols[3].values).toEqual(['UNIDENTIFIED', 'IDENTIFIED'])
    expect(again[0].checks).toHaveLength(2)
  })
})

describe('Spring com CHECK', () => {
  it('valores viram enum com @Enumerated; regra vira comentário', () => {
    const c = normContent({ schema: { tables: [{ id: 's', name: 'suspects', cols: [
      { id: 's1', name: 'id', type: 'BIGSERIAL', pk: true, ai: true },
      { id: 's2', name: 'identification_status', type: 'VARCHAR(20)', nn: true, values: ['UNIDENTIFIED', 'IDENTIFIED'] },
      { id: 's3', name: 'mood', type: 'VARCHAR(20)', values: ['muito bom', 'ruim'] },
    ], checks: [{ id: 'k', name: 'ck_x', expr: 'id > 0' }] }] } })
    const files = genSpring(c.schema, { pkg: 'com.x' })
    const by = (n) => files.find((f) => f.path.endsWith('/' + n))?.text
    expect(by('SuspectIdentificationStatus.java')).toContain('public enum SuspectIdentificationStatus {\n    UNIDENTIFIED,\n    IDENTIFIED\n}')
    expect(by('Suspect.java')).toContain('@Enumerated(EnumType.STRING)\n    @Column(name = "identification_status", nullable = false, length = 20)\n    private SuspectIdentificationStatus identificationStatus;')
    expect(by('Suspect.java')).toContain('// Valores permitidos (CHECK ck_suspects_mood): muito bom, ruim')
    expect(by('Suspect.java')).toContain('// Regra garantida pelo banco (migração): CHECK ck_x: id > 0')
  })
})
