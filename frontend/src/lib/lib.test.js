import { describe, expect, it } from 'vitest'
import { normContent } from './model.js'
import { applyRelation, fixRelation, genMermaid, genSQL, guessRelation, newColumn, parseSQL, planRelation, relationIssue, relations, singular } from './schema.js'
import { layoutSequence, newFlow, seqMermaid } from './sequence.js'
import { nextCode } from './errors.js'
import { checks } from './checks.js'
import { toMarkdown } from './markdown.js'

const schemaWith = () => {
  const room = { id: 't1', name: 'room', jn: false, x: 40, y: 40, cols: [newColumn('id', 'BIGSERIAL', { pk: true, nn: true, ai: true })] }
  const booking = { id: 't2', name: 'bookings', jn: false, x: 400, y: 40, cols: [newColumn('id', 'BIGSERIAL', { pk: true, nn: true, ai: true })] }
  return { dialect: 'pg', fkIdx: true, tables: [room, booking] }
}

describe('relacionamentos', () => {
  it('1:N cria a FK no lado N com o tipo da PK ajustado', () => {
    const s = schemaWith()
    const res = applyRelation(s, { mode: 'new', a: 't1', b: 't2', type: '1N', req: true, del: 'CASCADE' })
    const fk = s.tables[1].cols[1]
    expect(fk.name).toBe('room_id')
    expect(fk.type).toBe('BIGINT')
    expect(fk.ref).toEqual({ t: 't1', c: s.tables[0].cols[0].id })
    expect(fk.uq).toBe(false)
    expect(res.selectId).toBe('t2')
  })

  it('N:N cria tabela intermediária com PK composta', () => {
    const s = schemaWith()
    applyRelation(s, { mode: 'new', a: 't1', b: 't2', type: 'NN', req: true, del: 'NO ACTION' })
    const jn = s.tables[2]
    expect(jn.name).toBe('room_bookings')
    expect(jn.jn).toBe(true)
    expect(jn.cols.map((c) => c.name)).toEqual(['room_id', 'booking_id'])
    expect(jn.cols.every((c) => c.pk && c.del === 'CASCADE')).toBe(true)
  })

  it('avisa quando o lado 1 não tem chave', () => {
    const s = schemaWith()
    s.tables[0].cols[0].pk = false
    expect(planRelation(s, { mode: 'new', a: 't1', b: 't2', type: '1N' }).err).toMatch(/não tem PK/)
  })

  it('arrastar a PK até outra tabela escolhe a direção certa', () => {
    const s = schemaWith()
    const dlg = guessRelation(s.tables[0], s.tables[0].cols[0], s.tables[1], null)
    expect(dlg).toMatchObject({ a: 't1', b: 't2', type: '1N' })
  })

  it('singular em português', () => {
    expect(singular('transacoes')).toBe('transacao')
    expect(singular('fornecedores')).toBe('fornecedor')
    expect(singular('contas')).toBe('conta')
  })
})

describe('SQL', () => {
  it('gera DDL em ordem de dependência, com FK e índice', () => {
    const s = schemaWith()
    applyRelation(s, { mode: 'new', a: 't1', b: 't2', type: '1N', req: true, del: 'CASCADE' })
    const sql = genSQL(s, 'Teste')
    expect(sql.indexOf('CREATE TABLE room')).toBeLessThan(sql.indexOf('CREATE TABLE bookings'))
    expect(sql).toContain('FOREIGN KEY (room_id) REFERENCES room (id) ON DELETE CASCADE')
    expect(sql).toContain('CREATE INDEX idx_bookings_room_id')
  })

  it('lê de volta o próprio SQL', () => {
    const s = schemaWith()
    applyRelation(s, { mode: 'new', a: 't1', b: 't2', type: '1N', req: true, del: 'CASCADE' })
    const tables = parseSQL(genSQL(s))
    expect(tables.map((t) => t.name)).toEqual(['room', 'bookings'])
    const fk = tables[1].cols.find((c) => c.name === 'room_id')
    expect(fk.ref.t).toBe(tables[0].id)
    expect(fk.del).toBe('CASCADE')
  })

  it('importa ALTER TABLE com FOREIGN KEY e tipos com espaço', () => {
    const tables = parseSQL(`CREATE TABLE a (id serial primary key, nome character varying(20) not null);
      CREATE TABLE b (id int primary key, a_id int, criado timestamp with time zone);
      ALTER TABLE b ADD CONSTRAINT fk FOREIGN KEY (a_id) REFERENCES a(id) ON DELETE SET NULL;`)
    expect(tables[0].cols[1].type).toBe('VARCHAR(20)')
    expect(tables[1].cols[2].type).toBe('TIMESTAMPTZ')
    expect(tables[1].cols[1].del).toBe('SET NULL')
  })

  it('Mermaid usa a cardinalidade certa', () => {
    const s = schemaWith()
    applyRelation(s, { mode: 'new', a: 't1', b: 't2', type: '11', req: false, del: 'NO ACTION' })
    expect(genMermaid(s)).toContain('room |o--o| bookings')
  })
})

describe('fluxos', () => {
  it('Mermaid fecha blocos abertos', () => {
    const f = newFlow(null)
    f.steps.push({ id: 's9', k: 'opt', f: '', t: '', x: 'veio filtro' })
    const m = seqMermaid(f)
    expect(m).toContain('opt veio filtro')
    expect(m.trim().endsWith('end')).toBe(true)
  })

  it('layout tem uma seta por chamada', () => {
    const f = newFlow({ id: 'e1', method: 'POST', path: '/x', outs: [{ status: '201' }] })
    const l = layoutSequence(f)
    expect(l.items.filter((i) => i.type === 'arrow')).toHaveLength(4)
    expect(l.items.find((i) => i.type === 'arrow').full).toBe('POST /x')
  })
})

describe('conteúdo', () => {
  it('aceita o JSON exportado pela versão artifact', () => {
    const c = normContent({ id: 'p1', name: 'Biblioteca', folder: 'd1', rfc: { problem: 'x', status: 'Aprovado' }, errPrefix: 'QIT', errors: [{ code: 'QIT001017', http: '409' }] })
    expect(c.rfc.problem).toBe('x')
    expect(c.rfc.status).toBe('Aprovado')
    expect(c.errors[0].id).toMatch(/^x/)
    expect(nextCode(c)).toBe('QIT001018')
  })

  it('pendências apontam a aba certa e o documento sai em Markdown', () => {
    const c = normContent({})
    expect(checks(c).map((x) => x.tab)).toContain('contexto')
    const md = toMarkdown('Vazio', c)
    expect(md).toContain('# RFC — Vazio')
    expect(md).toContain('## Principal desafio')
  })
})

describe('chaves compostas', () => {
  const base = () => {
    const item = { id: 't1', name: 'order_item', x: 0, y: 0, keys: [], cols: [newColumn('order_id', 'BIGINT', { pk: true, nn: true }), newColumn('line_no', 'INT', { pk: true, nn: true })] }
    const ship = { id: 't2', name: 'shipment', x: 400, y: 0, keys: [], cols: [newColumn('id', 'BIGINT', { pk: true, nn: true })] }
    return { dialect: 'pg', fkIdx: true, tables: [item, ship] }
  }

  it('relação com PK composta cria uma coluna por parte e uma FK só', () => {
    const s = base()
    applyRelation(s, { mode: 'new', a: 't1', b: 't2', type: '1N', req: true, del: 'CASCADE' })
    const ship = s.tables[1]
    expect(ship.cols.map((c) => c.name)).toEqual(['id', 'order_item_order_id', 'order_item_line_no'])
    expect(ship.cols[1].ref.g).toBeTruthy()
    expect(ship.cols[1].ref.g).toBe(ship.cols[2].ref.g)
    const rels = relations(s)
    expect(rels).toHaveLength(1)
    expect(rels[0].cols).toHaveLength(2)
    const sql = genSQL(s)
    expect(sql).toContain('FOREIGN KEY (order_item_order_id, order_item_line_no) REFERENCES order_item (order_id, line_no) ON DELETE CASCADE')
    expect(sql).toContain('CREATE INDEX idx_shipment_order_item_order_id_order_item_line_no ON shipment (order_item_order_id, order_item_line_no);')
    expect(genMermaid(s)).toContain('order_item ||--o{ shipment')
  })

  it('arrastar de uma parte da PK ainda liga à chave inteira', () => {
    const s = base()
    const d = guessRelation(s.tables[0], s.tables[0].cols[0], s.tables[1], null)
    applyRelation(s, d)
    expect(relations(s)[0].rcs.map((c) => c.name)).toEqual(['order_id', 'line_no'])
  })

  it('nomes digitados reaproveitam colunas existentes', () => {
    const s = base()
    s.tables[1].cols.push(newColumn('oid', 'BIGINT'))
    const [p1, p2] = s.tables[0].cols
    applyRelation(s, { mode: 'new', a: 't1', b: 't2', type: '1N', req: true, del: 'NO ACTION', names: { [p1.id]: 'oid', [p2.id]: 'line' } })
    expect(s.tables[1].cols.map((c) => c.name)).toEqual(['id', 'oid', 'line'])
  })

  it('1:1 composto vira UNIQUE composto, e editar desfaz', () => {
    const s = base()
    applyRelation(s, { mode: 'new', a: 't1', b: 't2', type: '11', req: true, del: 'NO ACTION' })
    const ship = s.tables[1]
    expect(ship.keys).toHaveLength(1)
    expect(relations(s)[0].one).toBe(true)
    expect(genSQL(s)).toContain('CONSTRAINT uq_shipment_order_item_order_id_order_item_line_no UNIQUE (order_item_order_id, order_item_line_no)')
    applyRelation(s, { mode: 'edit', tid: 't2', cid: ship.cols[1].id, type: '1N', req: true, del: 'NO ACTION' })
    expect(ship.keys).toHaveLength(0)
  })

  it('UNIQUE e índice compostos no SQL', () => {
    const s = base()
    const t = s.tables[0]
    t.keys.push({ id: 'k1', kind: 'idx', name: '', cols: [{ c: t.cols[1].id, desc: true }] })
    expect(genSQL(s)).toContain('CREATE INDEX idx_order_item_line_no ON order_item (line_no DESC);')
  })

  it('aponta FK incompleta e corrige', () => {
    const s = base()
    const fk = newColumn('order_item_order_id', 'BIGINT', { nn: true, ref: { t: 't1', c: s.tables[0].cols[0].id } })
    s.tables[1].cols.push(fk)
    const issue = relationIssue(relations(s)[0])
    expect(issue.msg).toContain('chave de order_item é (order_id, line_no)')
    expect(fixRelation(s, 't2', fk.id)).toContain('order_item_line_no')
    expect(relationIssue(relations(s)[0])).toBe(null)
    expect(relations(s)[0].cols.map((c) => c.name)).toEqual(['order_item_order_id', 'order_item_line_no'])
  })

  it('importa FK composta, UNIQUE composto e CREATE INDEX', () => {
    const tables = parseSQL(`create table a (x int, y int, primary key (x, y));
      create table b (id int primary key, ax int, ay int, foreign key (ax, ay) references a (x, y), unique (ax, ay));
      create index idx_b_id on b (id desc);
      create index idx_b_ax_ay on b (ax, ay);`)
    const s = { dialect: 'pg', fkIdx: true, tables }
    const rels = relations(s)
    expect(rels).toHaveLength(1)
    expect(rels[0].cols.map((c) => c.name)).toEqual(['ax', 'ay'])
    expect(rels[0].one).toBe(true)
    expect(tables[1].keys.map((k) => k.kind)).toEqual(['uq', 'idx'])
    const again = parseSQL(genSQL(s))
    expect(relations({ tables: again })[0].cols).toHaveLength(2)
  })

  it('projeto antigo (FK de uma coluna, sem keys) continua igual', () => {
    const c = normContent({ schema: { tables: [{ id: 'a', name: 'a', cols: [{ id: 'a1', name: 'id', type: 'INT', pk: true }] }, { id: 'b', name: 'b', cols: [{ id: 'b1', name: 'a_id', type: 'INT', ref: { t: 'a', c: 'a1' } }] }] } })
    expect(c.schema.tables[1].keys).toEqual([])
    expect(relations(c.schema)).toHaveLength(1)
    expect(relationIssue(relations(c.schema)[0])).toBe(null)
  })
})
