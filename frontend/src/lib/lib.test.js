import { describe, expect, it } from 'vitest'
import { normContent } from './model.js'
import { applyRelation, genMermaid, genSQL, guessRelation, newColumn, parseSQL, planRelation, singular } from './schema.js'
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
