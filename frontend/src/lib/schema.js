import { nid } from './ids.js'

export const TYPES = ['INT', 'BIGINT', 'SMALLINT', 'SERIAL', 'BIGSERIAL', 'UUID', 'CHAR(36)', 'VARCHAR(255)', 'VARCHAR(100)', 'CHAR(11)', 'CHAR(14)', 'TEXT', 'BOOLEAN', 'DATE', 'TIME', 'TIMESTAMP', 'TIMESTAMPTZ', 'NUMERIC(15,2)', 'DECIMAL(10,2)', 'REAL', 'JSONB', 'BYTEA']
export const DIALECTS = { pg: 'PostgreSQL', my: 'MySQL', lite: 'SQLite' }
const RESERVED = new Set(['user', 'order', 'group', 'table', 'select', 'from', 'where', 'check', 'default', 'references', 'primary', 'key', 'index', 'desc', 'limit', 'value', 'values', 'column', 'to'])

/* ---------- geometria do canvas (sem medir o DOM) ---------- */
export const TABLE_W = 290
export const HEAD_H = 38
export const ROW_H = 28
export const tableHeight = (t) => HEAD_H + Math.max(1, t.cols.length) * ROW_H
export const rowY = (t, colId) => {
  const i = t.cols.findIndex((c) => c.id === colId)
  return t.y + HEAD_H + (i < 0 ? 0 : i) * ROW_H + ROW_H / 2
}

/* ---------- regras de coluna ---------- */
export const newColumn = (name, type, o = {}) => ({ id: nid('c'), name, type, pk: false, nn: false, uq: false, ai: false, def: '', note: '', ref: null, del: 'NO ACTION', ...o })
export const findTable = (schema, id) => schema.tables.find((t) => t.id === id) || null
export const findCol = (t, id) => (t ? t.cols.find((c) => c.id === id) || null : null)
export const isKey = (c) => !!c && (c.pk || c.uq)
export const keyOf = (t) => t.cols.find((c) => c.pk) || t.cols.find((c) => c.uq) || null
export const fkType = (pc) => ({ SERIAL: 'INT', BIGSERIAL: 'BIGINT' })[(pc.type || '').toUpperCase()] || pc.type
/** 1:1 quando a FK é única (UNIQUE ou PK simples). */
export const is11 = (t, c) => !!(c.uq || (c.pk && t.cols.filter((x) => x.pk).length === 1))
export const singular = (n) =>
  (n || 'tabela').replace(/coes$/, 'cao').replace(/oes$/, 'ao').replace(/([rzl])es$/, '$1').replace(/s$/, '')

export function clearBrokenRefs(schema) {
  for (const t of schema.tables) for (const c of t.cols) if (c.ref && !findCol(findTable(schema, c.ref.t), c.ref.c)) c.ref = null
}

export function relations(schema) {
  return schema.tables.flatMap((t) =>
    t.cols
      .filter((c) => c.ref && findCol(findTable(schema, c.ref.t), c.ref.c))
      .map((c) => {
        const r = findTable(schema, c.ref.t)
        const rc = findCol(r, c.ref.c)
        return { t, c, r, rc, one: is11(t, c), required: c.nn || c.pk }
      }),
  )
}

/* ---------- relacionamentos (janela "Novo relacionamento") ---------- */

/**
 * Calcula o que um relacionamento vai criar, sem alterar nada.
 * dlg: { mode: 'new'|'edit', a, b, type: '1N'|'N1'|'11'|'NN', parentColId?, childColId?, tid?, cid? }
 */
export function planRelation(schema, dlg) {
  if (dlg.mode === 'edit') {
    const child = findTable(schema, dlg.tid)
    const cc = findCol(child, dlg.cid)
    const parent = findTable(schema, cc.ref.t)
    return { parent, child, cc, pc: findCol(parent, cc.ref.c), name: cc.name }
  }
  const A = findTable(schema, dlg.a)
  const B = findTable(schema, dlg.b)
  if (!A || !B) return { err: 'Escolha as duas tabelas.' }
  if (dlg.type === 'NN') {
    const pa = keyOf(A)
    const pb = keyOf(B)
    if (!pa || !pb) return { A, B, err: `"${(pa ? B : A).name}" não tem PK — marque uma coluna como PK primeiro.` }
    const base = (A.name + '_' + B.name).replace(/[^\w]/g, '_')
    let jn = base
    for (let i = 2; schema.tables.some((t) => t.name === jn); i++) jn = base + '_' + i
    const na = singular(A.name) + '_' + pa.name
    let nb = singular(B.name) + '_' + pb.name
    if (nb === na) nb += '_2'
    return { A, B, pa, pb, jn, na, nb }
  }
  const [parent, child] = dlg.type === 'N1' ? [B, A] : [A, B]
  let pc = dlg.parentColId ? findCol(parent, dlg.parentColId) : null
  if (!isKey(pc)) pc = keyOf(parent)
  if (!pc) return { A, B, parent, child, err: `"${parent.name}" não tem PK — marque uma coluna como PK primeiro.` }
  let cc = dlg.childColId ? findCol(child, dlg.childColId) : null
  if (cc === pc) cc = null
  let name = cc ? cc.name : ''
  if (!cc) {
    const base = singular(parent.name) + '_' + pc.name
    name = base
    for (let i = 2; child.cols.some((c) => c.name === name); i++) name = base + '_' + i
  }
  return { A, B, parent, child, pc, cc, name }
}

/** Aplica o relacionamento no schema (mutável). Devolve { selectId, message }. */
export function applyRelation(schema, dlg) {
  const p = planRelation(schema, dlg)
  if (p.err) return null
  if (dlg.mode === 'edit') {
    p.cc.uq = dlg.type === '11'
    p.cc.nn = dlg.req
    p.cc.del = dlg.del
    return { selectId: p.child.id, message: 'Relacionamento atualizado' }
  }
  if (dlg.type === 'NN') {
    const { A, B, pa, pb } = p
    const t = {
      id: nid('t'),
      name: p.jn,
      jn: true,
      x: A === B ? A.x + 300 : Math.round((A.x + B.x) / 2),
      y: Math.round(Math.max(A.y + tableHeight(A), B.y + tableHeight(B)) + 60),
      cols: [
        newColumn(p.na, fkType(pa), { pk: true, nn: true, ref: { t: A.id, c: pa.id }, del: 'CASCADE' }),
        newColumn(p.nb, fkType(pb), { pk: true, nn: true, ref: { t: B.id, c: pb.id }, del: 'CASCADE' }),
      ],
    }
    schema.tables.push(t)
    return { selectId: t.id, message: `Tabela intermediária ${p.jn} criada (N:N)` }
  }
  const { parent, child, pc } = p
  let cc = p.cc
  if (!cc) {
    cc = newColumn(p.name, fkType(pc))
    child.cols.push(cc)
  }
  cc.type = fkType(pc)
  cc.ref = { t: parent.id, c: pc.id }
  cc.nn = dlg.req
  cc.del = dlg.del
  cc.uq = dlg.type === '11'
  return { selectId: child.id, message: `Relação ${dlg.type === '11' ? '1:1' : '1:N'} criada: ${child.name}.${cc.name} → ${parent.name}.${pc.name}` }
}

/** Decide pai/filho quando a pessoa arrasta de uma coluna até outra tabela/coluna. */
export function guessRelation(aT, aC, bT, bC) {
  let parent, child, parentColId, childColId
  if (bC && isKey(bC) && !isKey(aC)) [parent, child, parentColId, childColId] = [bT, aT, bC.id, aC.id]
  else if (bC && isKey(aC) && !isKey(bC)) [parent, child, parentColId, childColId] = [aT, bT, aC.id, bC.id]
  else if (isKey(aC)) [parent, child, parentColId] = [aT, bT, aC.id]
  else [parent, child, childColId] = [bT, aT, aC.id]
  const cc = childColId ? findCol(child, childColId) : null
  return { mode: 'new', a: parent.id, b: child.id, parentColId, childColId, type: cc && cc.uq ? '11' : '1N', req: true, del: 'NO ACTION' }
}

export function autoLayout(schema, width = 1200) {
  const n = schema.tables.length
  if (!n) return
  const per = Math.max(1, Math.min(Math.ceil(Math.sqrt(n * 1.5)), Math.floor((width - 40) / 350) || 1))
  let y = 40
  for (let r = 0; r * per < n; r++) {
    let h = 0
    schema.tables.slice(r * per, r * per + per).forEach((t, i) => {
      t.x = 40 + i * 350
      t.y = y
      h = Math.max(h, tableHeight(t))
    })
    y += h + 60
  }
}

/* ---------- SQL ---------- */
function quote(dialect, n) {
  n = n || 'sem_nome'
  if (/^[a-z_][a-z0-9_]*$/.test(n) && !RESERVED.has(n)) return n
  return dialect === 'my' ? '`' + n.replace(/`/g, '``') + '`' : '"' + n.replace(/"/g, '""') + '"'
}
function mapType(dialect, c) {
  const t = (c.type || 'TEXT').trim()
  const u = t.toUpperCase()
  if (dialect === 'pg') return t
  if (dialect === 'my') return { UUID: 'CHAR(36)', JSONB: 'JSON', TIMESTAMPTZ: 'TIMESTAMP', SERIAL: 'INT', BIGSERIAL: 'BIGINT', BYTEA: 'BLOB' }[u] || t
  return { SERIAL: 'INTEGER', BIGSERIAL: 'INTEGER', INT: 'INTEGER', BIGINT: 'INTEGER', UUID: 'TEXT', JSONB: 'TEXT', TIMESTAMPTZ: 'TEXT', BYTEA: 'BLOB' }[u] || t
}
const ident = (s) => s.toLowerCase().replace(/[^a-z0-9_]/g, '_')

export function genSQL(schema, title = '') {
  const dialect = schema.dialect || 'pg'
  const Q = (n) => quote(dialect, n)
  if (!schema.tables.length) return '-- Nenhuma tabela ainda'
  const order = []
  const seen = new Set()
  const temp = new Set()
  const visit = (t) => {
    if (seen.has(t.id) || temp.has(t.id)) return
    temp.add(t.id)
    for (const c of t.cols) if (c.ref && c.ref.t !== t.id) { const r = findTable(schema, c.ref.t); if (r) visit(r) }
    temp.delete(t.id)
    seen.add(t.id)
    order.push(t)
  }
  schema.tables.forEach(visit)
  const done = new Set()
  const out = [`-- ${title ? title + ' · ' : ''}${DIALECTS[dialect]}`]
  const later = []
  const idx = []
  for (const t of order) {
    const pks = t.cols.filter((c) => c.pk)
    const lines = []
    let pkInline = false
    for (const c of t.cols) {
      const u = (c.type || '').toUpperCase()
      let s
      if (dialect === 'lite' && c.ai && c.pk && pks.length === 1) {
        s = `  ${Q(c.name)} INTEGER PRIMARY KEY AUTOINCREMENT`
        pkInline = true
      } else {
        s = `  ${Q(c.name)} ${mapType(dialect, c)}`
        if (c.ai && dialect === 'pg' && !/SERIAL/.test(u)) s += ' GENERATED BY DEFAULT AS IDENTITY'
        if (c.ai && dialect === 'my') s += ' AUTO_INCREMENT'
        if (c.nn || c.pk) s += ' NOT NULL'
        if (c.uq && !c.pk) s += ' UNIQUE'
        if (c.def !== '' && c.def != null) s += ' DEFAULT ' + c.def
      }
      lines.push(s)
    }
    if (pks.length && !pkInline) lines.push(`  PRIMARY KEY (${pks.map((c) => Q(c.name)).join(', ')})`)
    for (const c of t.cols) {
      if (!c.ref) continue
      const r = findTable(schema, c.ref.t)
      const rc = findCol(r, c.ref.c)
      if (!rc) continue
      const fk = `CONSTRAINT ${Q(ident('fk_' + t.name + '_' + c.name))} FOREIGN KEY (${Q(c.name)}) REFERENCES ${Q(r.name)} (${Q(rc.name)})${c.del && c.del !== 'NO ACTION' ? ' ON DELETE ' + c.del : ''}`
      if (dialect === 'lite' || done.has(r.id) || r.id === t.id) lines.push('  ' + fk)
      else later.push(`ALTER TABLE ${Q(t.name)} ADD ${fk};`)
      if (schema.fkIdx && !c.uq && !(c.pk && pks[0] === c)) idx.push(`CREATE INDEX ${Q(ident('idx_' + t.name + '_' + c.name))} ON ${Q(t.name)} (${Q(c.name)});`)
    }
    out.push(
      lines.length
        ? `CREATE TABLE ${Q(t.name)} (\n${lines.join(',\n')}\n)${dialect === 'my' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : ''};`
        : `-- ${t.name || 'sem_nome'}: tabela sem colunas`,
    )
    done.add(t.id)
  }
  if (later.length) out.push('-- Relacionamentos circulares\n' + later.join('\n'))
  if (idx.length) out.push(idx.join('\n'))
  return out.join('\n\n')
}

export function genMermaid(schema) {
  const s = (n) => (n || 'x').replace(/[^\w]/g, '_')
  const tp = (t) => (t || 'TEXT').trim().replace(/\s+/g, '_').replace(/[(,]/g, '_').replace(/[^\w]/g, '')
  let o = 'erDiagram\n'
  for (const t of schema.tables) {
    if (!t.cols.length) { o += `  ${s(t.name)} {\n  }\n`; continue }
    o += `  ${s(t.name)} {\n` + t.cols.map((c) => {
      const k = [c.pk && 'PK', c.ref && 'FK', c.uq && !c.pk && 'UK'].filter(Boolean).join(', ')
      return `    ${tp(c.type)} ${s(c.name)}${k ? ' ' + k : ''}${c.note ? ' "' + c.note.replace(/"/g, "'") + '"' : ''}`
    }).join('\n') + '\n  }\n'
  }
  for (const { t, c, r, one, required } of relations(schema)) o += `  ${s(r.name)} ${required ? '||' : '|o'}--${one ? 'o|' : 'o{'} ${s(t.name)} : "${s(c.name)}"\n`
  return o
}

/* ---------- importação de CREATE TABLE ---------- */
function splitTop(b) {
  const out = []
  let d = 0, q = null, cur = ''
  for (const ch of b) {
    if (q) { cur += ch; if (ch === q) q = null; continue }
    if (ch === "'" || ch === '"' || ch === '`') { q = ch; cur += ch; continue }
    if (ch === '(') d++
    if (ch === ')') d--
    if (ch === ',' && !d) { out.push(cur); cur = '' } else cur += ch
  }
  out.push(cur)
  return out
}
const unq = (s) => s.trim().replace(/^[`"[]|[`"\]]$/g, '')
const lastName = (s) => { const p = s.trim().split('.'); return unq(p[p.length - 1]) }
const ID = '([`"\\[\\]\\w.]+)'

export function parseSQL(src) {
  src = src.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')
  const tables = [], by = {}, pend = []
  const re = new RegExp('create\\s+(?:temporary\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?' + ID + '\\s*\\(', 'gi')
  let m
  while ((m = re.exec(src))) {
    let j = re.lastIndex, d = 1
    const i = j
    for (; j < src.length && d; j++) { if (src[j] === '(') d++; else if (src[j] === ')') d-- }
    const body = src.slice(i, j - 1)
    re.lastIndex = j
    const t = { id: nid('t'), name: lastName(m[1]), jn: false, x: 0, y: 0, cols: [] }
    tables.push(t)
    by[t.name.toLowerCase()] = t
    const find = (n) => t.cols.find((c) => c.name.toLowerCase() === unq(n).toLowerCase())
    for (const part of splitTop(body)) {
      const p = part.trim()
      if (!p) continue
      let mm
      if ((mm = p.match(/^(?:constraint\s+\S+\s+)?primary\s+key\s*\(([^)]*)\)/i))) { mm[1].split(',').forEach((n) => { const c = find(n); if (c) { c.pk = true; c.nn = true } }); continue }
      if ((mm = p.match(new RegExp('^(?:constraint\\s+\\S+\\s+)?foreign\\s+key\\s*\\(([^)]*)\\)\\s*references\\s+' + ID + '\\s*\\(([^)]*)\\)([\\s\\S]*)$', 'i')))) { pend.push([t, unq(mm[1].split(',')[0]), lastName(mm[2]), unq(mm[3].split(',')[0]), mm[4]]); continue }
      if ((mm = p.match(/^(?:constraint\s+\S+\s+)?unique\s*(?:key|index)?\s*\S*?\s*\(([^)]*)\)/i))) { const ns = mm[1].split(','); if (ns.length === 1) { const c = find(ns[0]); if (c) c.uq = true } continue }
      if (/^(key|index|check|constraint|fulltext|spatial|exclude|like)\b/i.test(p)) continue
      const cm = p.match(/^(`[^`]+`|"[^"]+"|\[[^\]]+\]|\S+)\s+([\s\S]*)$/)
      if (!cm) continue
      const tm = cm[2].match(/^([a-z_][\w]*(?:\s+(?:varying|precision|unsigned))?(?:\s*\([^)]*\))?(?:\s+with(?:out)?\s+time\s+zone)?)([\s\S]*)$/i)
      let type = tm ? tm[1] : 'TEXT'
      const rest = tm ? tm[2] : cm[2]
      type = type.replace(/\s+/g, ' ').replace(/\s*\(\s*/, '(').replace(/\s*,\s*/g, ',').toUpperCase()
        .replace(/^CHARACTER VARYING/, 'VARCHAR').replace(/^TIMESTAMP WITH TIME ZONE/, 'TIMESTAMPTZ').replace(/^TIMESTAMP WITHOUT TIME ZONE/, 'TIMESTAMP').replace(/^INTEGER$/, 'INT')
      const c = newColumn(unq(cm[1]), type)
      c.pk = /primary\s+key/i.test(rest)
      c.nn = c.pk || /not\s+null/i.test(rest)
      c.uq = /\bunique\b/i.test(rest)
      c.ai = /auto_increment|autoincrement|identity/i.test(rest) || /SERIAL/.test(type)
      const dm = rest.match(/default\s+('(?:[^']|'')*'|\([^)]*\)|[\w.:]+(?:\(\))?)/i)
      if (dm) c.def = dm[1]
      const rm = rest.match(new RegExp('references\\s+' + ID + '\\s*(?:\\(([^)]*)\\))?([\\s\\S]*)', 'i'))
      t.cols.push(c)
      if (rm) pend.push([t, c.name, lastName(rm[1]), rm[2] ? unq(rm[2].split(',')[0]) : '', rm[3] || ''])
    }
  }
  const are = new RegExp('alter\\s+table\\s+(?:only\\s+)?(?:if\\s+exists\\s+)?' + ID + '\\s+add\\s+(?:constraint\\s+\\S+\\s+)?foreign\\s+key\\s*\\(([^)]*)\\)\\s*references\\s+' + ID + '\\s*\\(([^)]*)\\)([^;]*)', 'gi')
  while ((m = are.exec(src))) { const t = by[lastName(m[1]).toLowerCase()]; if (t) pend.push([t, unq(m[2].split(',')[0]), lastName(m[3]), unq(m[4].split(',')[0]), m[5]]) }
  for (const [t, cn, rtn, rcn, rest] of pend) {
    const c = t.cols.find((x) => x.name.toLowerCase() === cn.toLowerCase())
    const rt = by[rtn.toLowerCase()]
    if (!c || !rt) continue
    const rc = rcn ? rt.cols.find((x) => x.name.toLowerCase() === rcn.toLowerCase()) : rt.cols.find((x) => x.pk)
    if (!rc) continue
    c.ref = { t: rt.id, c: rc.id }
    const dm = rest.match(/on\s+delete\s+(cascade|set\s+null|restrict|no\s+action)/i)
    if (dm) c.del = dm[1].toUpperCase().replace(/\s+/, ' ')
  }
  return tables
}
