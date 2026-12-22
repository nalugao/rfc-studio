import { nid } from './ids.js'

export const TYPES = ['INT', 'BIGINT', 'SMALLINT', 'SERIAL', 'BIGSERIAL', 'UUID', 'CHAR(36)', 'VARCHAR(255)', 'VARCHAR(100)', 'CHAR(11)', 'CHAR(14)', 'TEXT', 'BOOLEAN', 'DATE', 'TIME', 'TIMESTAMP', 'TIMESTAMPTZ', 'NUMERIC(15,2)', 'DECIMAL(10,2)', 'REAL', 'JSONB', 'BYTEA']
export const DIALECTS = { pg: 'PostgreSQL', my: 'MySQL', lite: 'SQLite' }
const RESERVED = new Set(['user', 'order', 'group', 'table', 'select', 'from', 'where', 'check', 'default', 'references', 'primary', 'key', 'index', 'desc', 'limit', 'value', 'values', 'column', 'to'])
export const needsQuote = (n) => !/^[a-z_][a-z0-9_]*$/.test(n || '') || RESERVED.has(n)

/* ---------- geometria do canvas (sem medir o DOM) ---------- */
export const TABLE_W = 290
export const TABLE_MIN_W = 220
export const TABLE_MAX_W = 640
const clampW = (w) => Math.min(TABLE_MAX_W, Math.max(TABLE_MIN_W, Math.round(w)))
/** Largura da tabela no canvas: a que a pessoa ajustou (t.w) ou a padrão. */
export const tableWidth = (t) => (t && t.w ? clampW(t.w) : TABLE_W)

/**
 * Largura que cabe o maior nome de coluna e tipo, sem medir o DOM (estimativa por caractere,
 * nas fontes do card). Usada no "ajustar ao conteúdo".
 */
export function fitWidth(t) {
  const row = (c) => 12 + 74 + 6 + c.name.length * 7.6 + (c.nn || c.pk ? 0 : 8) + (c.ref ? 30 : 0) + 10 + (c.type || '').length * 7.7 + 16
  const head = 24 + (t.name || '').length * 9 + 90
  return Math.min(TABLE_MAX_W, Math.max(TABLE_MIN_W, Math.ceil(Math.max(head, ...t.cols.map(row)) / 10) * 10))
}

/**
 * Depois de alargar uma tabela: se ela passou por cima de alguma vizinha à direita, empurra todas as
 * tabelas que estão à direita dela pela mesma distância, mantendo o desenho. Devolve quanto empurrou.
 */
export function makeRoom(schema, tid, gap = 60) {
  const t = findTable(schema, tid)
  if (!t) return 0
  const right = t.x + tableWidth(t)
  const h = tableHeight(t)
  const hit = schema.tables.filter((o) => o !== t && o.x > t.x && o.x < right + gap && o.y < t.y + h && o.y + tableHeight(o) > t.y)
  if (!hit.length) return 0
  const dx = right + gap - Math.min(...hit.map((o) => o.x))
  for (const o of schema.tables) if (o !== t && o.x > t.x) o.x += dx
  return dx
}

/** Duplica a tabela (colunas, chaves e FKs para ela mesma) num lugar livre ao lado. Devolve a cópia. */
export function duplicateTable(schema, tid) {
  const t = findTable(schema, tid)
  if (!t) return null
  const map = {}
  const copy = { ...structuredClone(t), id: nid('t') }
  let name = t.name + '_copia'
  for (let i = 2; schema.tables.some((x) => x.name === name); i++) name = `${t.name}_copia${i}`
  copy.name = name
  copy.jn = false
  copy.cols.forEach((c) => { const n = nid('c'); map[c.id] = n; c.id = n })
  copy.cols.forEach((c) => { if (c.ref && c.ref.t === t.id) c.ref = { ...c.ref, t: copy.id, c: map[c.ref.c] } })
  copy.keys = (copy.keys || []).map((k) => ({ ...k, id: nid('k'), cols: k.cols.map((x) => ({ ...x, c: map[x.c] })) }))
  copy.checks = (copy.checks || []).map((k) => ({ ...k, id: nid('k'), name: '' }))
  const w = tableWidth(t)
  const h = tableHeight(t)
  const hits = (x, y) => schema.tables.some((o) => x < o.x + tableWidth(o) + 20 && x + w + 20 > o.x && y < o.y + tableHeight(o) + 20 && y + h + 20 > o.y)
  const tries = [[t.x + w + 60, t.y], [t.x, t.y + h + 60]]
  for (let i = 1; i <= 40; i++) tries.push([t.x + w + 60, t.y + i * 40], [t.x, t.y + h + 60 + i * 40])
  const spot = tries.find(([x, y]) => !hits(x, y)) || [t.x + 30, t.y + 30]
  ;[copy.x, copy.y] = spot
  schema.tables.push(copy)
  return copy
}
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
export const singular = (n) =>
  (n || 'tabela').replace(/coes$/, 'cao').replace(/oes$/, 'ao').replace(/([rzl])es$/, '$1').replace(/s$/, '')

/* ---------- chaves compostas ----------
 * Uma FK de várias colunas é um grupo: cada coluna guarda ref { t, c, g } e todas
 * as colunas do grupo têm o mesmo g. FK de uma coluna só não tem g.
 * UNIQUE e índices de várias colunas ficam em t.keys: { id, kind: 'uq'|'idx', name, cols: [{ c, desc }] }. */
export const pkCols = (t) => t.cols.filter((c) => c.pk)
export const groupKey = (c) => (c.ref && c.ref.g) || c.id
export const groupCols = (t, c) => (c.ref && c.ref.g ? t.cols.filter((x) => x.ref && x.ref.g === c.ref.g) : [c])
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x))

/** A combinação dessas colunas é única na tabela (PK inteira, UNIQUE de uma coluna ou UNIQUE composto)? */
export function isUniqueSet(t, ids) {
  if (!ids.length) return false
  if (ids.length === 1 && findCol(t, ids[0])?.uq) return true
  if (sameSet(pkCols(t).map((c) => c.id), ids)) return true
  return (t.keys || []).some((k) => k.kind === 'uq' && sameSet(k.cols.map((x) => x.c), ids))
}
/** Colunas que identificam a tabela: a PK (simples ou composta) ou, sem PK, a primeira UNIQUE. */
export function parentKey(t) {
  const pk = pkCols(t)
  if (pk.length) return pk
  const u = t.cols.find((c) => c.uq)
  return u ? [u] : []
}
/** 1:1 quando a FK (com todas as suas colunas) é única na tabela filha. */
export const is11 = (t, c) => isUniqueSet(t, groupCols(t, c).map((x) => x.id))

/* ---------- CHECK ----------
 * c.values = ['A', 'B'] → CHECK (c IN ('A', 'B')), com nome ck_<tabela>_<coluna>.
 * t.checks = [{ id, name, expr }] → CONSTRAINT nome CHECK (expr), para regras entre colunas.
 */
export const sqlString = (v) => `'${String(v).replace(/'/g, "''")}'`
export const valuesCheckName = (t, c) => ident('ck_' + t.name + '_' + c.name)
export const checkName = (t, k) => k.name || ident('ck_' + t.name + '_' + ((t.checks || []).indexOf(k) + 1))
/** O DEFAULT da coluna, sem aspas, quando é um texto literal ('X'); senão null. */
export function defaultLiteral(c) {
  const m = (c.def || '').trim().match(/^'((?:[^']|'')*)'(?:::[\w ]+)?$/)
  return m ? m[1].replace(/''/g, "'") : null
}

/**
 * Lê uma expressão de CHECK do tipo "coluna IN ('A', 'B')" (também no formato do pg_dump,
 * "((col)::text = ANY ((ARRAY['A'::character varying, ...])::text[]))"). Devolve { col, values } ou null.
 */
export function parseInCheck(expr) {
  const s = String(expr).replace(/::[a-z_ ]+(\[\])?/gi, '').trim()
  const list = (body) => {
    const vals = []
    const re = /'((?:[^']|'')*)'/g
    let m
    while ((m = re.exec(body))) vals.push(m[1].replace(/''/g, "'"))
    return body.replace(re, '').replace(/[\s,]/g, '') ? null : vals
  }
  let m = s.match(/^\(*\s*("?[A-Za-z_]\w*"?)\s*\)*\s+in\s*\(([^()]*)\)\s*\)*$/i)
  if (m) { const v = list(m[2]); return v && v.length ? { col: m[1].replace(/"/g, ''), values: v } : null }
  m = s.match(/^\(*\s*("?[A-Za-z_]\w*"?)\s*\)*\s*=\s*any\s*\(+\s*array\s*\[([^\]]*)\]\s*\)*\s*$/i)
  if (m) { const v = list(m[2]); return v && v.length ? { col: m[1].replace(/"/g, ''), values: v } : null }
  return null
}

export function keyName(t, k) {
  if (k.name) return k.name
  const names = k.cols.map((x) => findCol(t, x.c)?.name).filter(Boolean)
  return ident((k.kind === 'uq' ? 'uq_' : 'idx_') + t.name + '_' + names.join('_'))
}

/** Liga ou desliga a unicidade de um conjunto de colunas (UQ da coluna ou UNIQUE composto). */
export function setUnique(t, ids, on) {
  if (ids.length === 1) {
    const c = findCol(t, ids[0])
    if (c) c.uq = on
    return
  }
  t.keys = t.keys || []
  const i = t.keys.findIndex((k) => k.kind === 'uq' && sameSet(k.cols.map((x) => x.c), ids))
  if (on && i < 0 && !sameSet(pkCols(t).map((c) => c.id), ids)) t.keys.push({ id: nid('k'), kind: 'uq', name: '', cols: ids.map((c) => ({ c, desc: false })) })
  if (!on && i >= 0) t.keys.splice(i, 1)
}

/** Remove a relação inteira (todas as colunas do grupo); as colunas ficam. */
export function dropRelation(t, cid) {
  const c = findCol(t, cid)
  if (c) for (const x of groupCols(t, c)) x.ref = null
}
/** Remove as relações em que alguma coluna satisfaz pred(ref) — sempre o grupo inteiro. */
export function clearRefs(schema, pred) {
  for (const t of schema.tables) for (const c of [...t.cols]) if (c.ref && pred(c.ref, t)) dropRelation(t, c.id)
}
/** Tira de t.keys colunas que não existem mais e chaves que ficaram vazias. */
export function pruneKeys(schema) {
  for (const t of schema.tables) {
    t.keys = (t.keys || []).map((k) => ({ ...k, cols: k.cols.filter((x) => findCol(t, x.c)) })).filter((k) => k.cols.length)
  }
}

export function clearBrokenRefs(schema) {
  clearRefs(schema, (r) => !findCol(findTable(schema, r.t), r.c))
  pruneKeys(schema)
}

/**
 * Geometria da linha de um relacionamento (pé de galinha), usada pelo canvas e pelo diagrama do documento.
 * Devolve o caminho SVG, os círculos (opcionalidade) e o ponto do rótulo.
 */
export function relationPath({ t, r, cols, rcs, one, required }) {
  const avgY = (tb, cs) => cs.reduce((a, x) => a + rowY(tb, x.id), 0) / cs.length
  const ay = avgY(t, cols)
  const by = avgY(r, rcs)
  const a = { l: t.x, r: t.x + tableWidth(t) }
  const b = { l: r.x, r: r.x + tableWidth(r) }
  let x1, x2, d1, d2
  if (t.id !== r.id && a.r + 30 < b.l) [x1, x2, d1, d2] = [a.r, b.l, 1, -1]
  else if (t.id !== r.id && b.r + 30 < a.l) [x1, x2, d1, d2] = [a.l, b.r, -1, 1]
  else [x1, x2, d1, d2] = [a.r, b.r, 1, 1]
  const k = Math.max(46, Math.abs(x2 - x1) / 2)
  let d = `M${x1} ${ay}C${x1 + d1 * k} ${ay} ${x2 + d2 * k} ${by} ${x2} ${by}`
  d += one ? `M${x1 + d1 * 10} ${ay - 7}V${ay + 7}` : `M${x1 + d1 * 14} ${ay}L${x1} ${ay - 7}M${x1 + d1 * 14} ${ay}L${x1} ${ay + 7}`
  const circles = [{ cx: x1 + d1 * 21, cy: ay }]
  if (required) d += `M${x2 + d2 * 8} ${by - 7}V${by + 7}M${x2 + d2 * 13} ${by - 7}V${by + 7}`
  else {
    d += `M${x2 + d2 * 8} ${by - 7}V${by + 7}`
    circles.push({ cx: x2 + d2 * 17, cy: by })
  }
  const label = (one ? '1:1' : '1:N') + (cols.length > 1 ? `·${cols.length}` : '')
  return { d, circles, mx: (4 * x1 + 4 * x2 + 3 * k * (d1 + d2)) / 8, my: (ay + by) / 2, label, x1, x2, d1, d2, k }
}

export function relations(schema) {
  const out = []
  for (const t of schema.tables) {
    const seen = new Set()
    for (const c of t.cols) {
      if (!c.ref || seen.has(groupKey(c))) continue
      seen.add(groupKey(c))
      const r = findTable(schema, c.ref.t)
      if (!r) continue
      const cols = groupCols(t, c).filter((x) => findCol(r, x.ref.c))
      if (!cols.length) continue
      const rcs = cols.map((x) => findCol(r, x.ref.c))
      out.push({ key: groupKey(c), t, c: cols[0], cols, r, rc: rcs[0], rcs, one: isUniqueSet(t, cols.map((x) => x.id)), required: cols.every((x) => x.nn || x.pk) })
    }
  }
  return out
}

const list = (cols) => (cols.length === 1 ? cols[0].name : `(${cols.map((x) => x.name).join(', ')})`)

/** Problema da relação: ela precisa apontar para algo único no pai (a chave inteira). */
export function relationIssue(rel) {
  const { t, r, cols, rcs } = rel
  if (isUniqueSet(r, rcs.map((x) => x.id))) return null
  const key = parentKey(r)
  const where = `${t.name}.${list(cols)}`
  if (!key.length) return { msg: `FK em ${where} aponta para ${r.name}, que não tem chave primária`, fixable: false }
  return {
    msg: `FK incompleta em ${t.name}: ${list(cols)} aponta para ${list(rcs)}, mas a chave de ${r.name} é ${list(key)}`,
    fixable: true,
  }
}

/** Completa a FK para cobrir a chave inteira do pai, criando as colunas que faltam. */
export function fixRelation(schema, tid, cid) {
  const t = findTable(schema, tid)
  const c = findCol(t, cid)
  if (!c || !c.ref) return null
  const r = findTable(schema, c.ref.t)
  const key = r ? parentKey(r) : []
  if (!key.length) return null
  const cols = groupCols(t, c)
  const req = cols.every((x) => x.nn || x.pk)
  const g = key.length > 1 ? c.ref.g || nid('g') : null
  for (const x of cols) if (!key.some((k) => k.id === x.ref.c)) x.ref = null
  let at = t.cols.indexOf(cols[cols.length - 1]) + 1
  const made = []
  for (const pc of key) {
    let cc = cols.find((x) => x.ref && x.ref.c === pc.id)
    if (!cc) {
      const base = singular(r.name) + '_' + pc.name
      let name = base
      for (let i = 2; t.cols.some((x) => x.name === name); i++) name = base + '_' + i
      cc = newColumn(name, fkType(pc), { nn: req, del: c.del })
      t.cols.splice(at++, 0, cc)
      made.push(name)
    }
    cc.ref = g ? { t: r.id, c: pc.id, g } : { t: r.id, c: pc.id }
  }
  return made.length ? `Coluna${made.length > 1 ? 's' : ''} ${made.join(', ')} criada${made.length > 1 ? 's' : ''} em ${t.name}` : `FK de ${t.name} corrigida`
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
    const parts = groupCols(child, cc).map((x) => ({ cc: x, pc: findCol(parent, x.ref.c), name: x.name })).filter((p) => p.pc)
    return { parent, child, cc, parts, pc: parts[0].pc, name: cc.name }
  }
  const A = findTable(schema, dlg.a)
  const B = findTable(schema, dlg.b)
  if (!A || !B) return { err: 'Escolha as duas tabelas.' }
  if (dlg.type === 'NN') {
    const pa = parentKey(A)
    const pb = parentKey(B)
    if (!pa.length || !pb.length) return { A, B, err: `"${(pa.length ? B : A).name}" não tem PK — marque uma coluna como PK primeiro.` }
    const base = (A.name + '_' + B.name).replace(/[^\w]/g, '_')
    let jn = base
    for (let i = 2; schema.tables.some((t) => t.name === jn); i++) jn = base + '_' + i
    const used = new Set()
    const nameFor = (tb, pc) => {
      let n = singular(tb.name) + '_' + pc.name
      while (used.has(n)) n += '_2'
      used.add(n)
      return n
    }
    const na = pa.map((pc) => nameFor(A, pc))
    const nb = pb.map((pc) => nameFor(B, pc))
    return { A, B, pa, pb, jn, na, nb }
  }
  const [parent, child] = dlg.type === 'N1' ? [B, A] : [A, B]
  const chosen = dlg.parentColId ? findCol(parent, dlg.parentColId) : null
  const pcs = chosen && isUniqueSet(parent, [chosen.id]) ? [chosen] : parentKey(parent)
  if (!pcs.length) return { A, B, parent, child, err: `"${parent.name}" não tem PK — marque uma coluna como PK primeiro.` }
  const used = new Set()
  const parts = pcs.map((pc) => {
    const typed = dlg.names ? dlg.names[pc.id] : undefined
    let cc = null
    if (typed != null) cc = child.cols.find((c) => c.name === typed.trim() && c !== pc) || null
    else if (pcs.length === 1 && dlg.childColId) {
      cc = findCol(child, dlg.childColId)
      if (cc === pc) cc = null
    }
    let name = typed != null ? typed.trim() : cc ? cc.name : ''
    if (typed == null && !cc) {
      const base = singular(parent.name) + '_' + pc.name
      name = base
      for (let i = 2; child.cols.some((c) => c.name === name) || used.has(name); i++) name = base + '_' + i
    }
    used.add(name)
    return { pc, cc, name }
  })
  const plan = { A, B, parent, child, parts, pc: parts[0].pc, cc: parts[0].cc, name: parts[0].name }
  if (parts.some((p) => !p.name)) return { ...plan, err: 'Dê um nome para cada coluna da FK.' }
  if (new Set(parts.map((p) => p.name)).size < parts.length) return { ...plan, err: 'As colunas da FK precisam ter nomes diferentes.' }
  return plan
}

/** Aplica o relacionamento no schema (mutável). Devolve { selectId, message }. */
export function applyRelation(schema, dlg) {
  const p = planRelation(schema, dlg)
  if (p.err) return null
  if (dlg.mode === 'edit') {
    for (const { cc } of p.parts) {
      cc.nn = dlg.req
      cc.del = dlg.del
    }
    setUnique(p.child, p.parts.map((x) => x.cc.id), dlg.type === '11')
    return { selectId: p.child.id, message: 'Relacionamento atualizado' }
  }
  if (dlg.type === 'NN') {
    const { A, B, pa, pb } = p
    const side = (tb, pcs, names) => {
      const g = pcs.length > 1 ? nid('g') : null
      return pcs.map((pc, i) => newColumn(names[i], fkType(pc), { pk: true, nn: true, ref: g ? { t: tb.id, c: pc.id, g } : { t: tb.id, c: pc.id }, del: 'CASCADE' }))
    }
    const t = {
      id: nid('t'),
      name: p.jn,
      jn: true,
      x: A === B ? A.x + 300 : Math.round((A.x + B.x) / 2),
      y: Math.round(Math.max(A.y + tableHeight(A), B.y + tableHeight(B)) + 60),
      cols: [...side(A, pa, p.na), ...side(B, pb, p.nb)],
      keys: [],
    }
    schema.tables.push(t)
    return { selectId: t.id, message: `Tabela intermediária ${p.jn} criada (N:N)` }
  }
  const { parent, child, parts } = p
  const g = parts.length > 1 ? nid('g') : null
  const cols = parts.map(({ pc, cc, name }) => {
    if (!cc) {
      cc = newColumn(name, fkType(pc))
      child.cols.push(cc)
    }
    cc.type = fkType(pc)
    cc.ref = g ? { t: parent.id, c: pc.id, g } : { t: parent.id, c: pc.id }
    cc.nn = dlg.req
    cc.del = dlg.del
    return cc
  })
  setUnique(child, cols.map((c) => c.id), dlg.type === '11')
  return { selectId: child.id, message: `Relação ${dlg.type === '11' ? '1:1' : '1:N'} criada: ${child.name}.${list(cols)} → ${parent.name}.${list(parts.map((x) => x.pc))}` }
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
  // colunas da grade com a largura da maior tabela de cada coluna (tabelas podem ter larguras diferentes)
  const colW = []
  schema.tables.forEach((t, i) => { colW[i % per] = Math.max(colW[i % per] || 0, tableWidth(t)) })
  const colX = colW.map((_, i) => 40 + colW.slice(0, i).reduce((a, w) => a + w + 60, 0))
  let y = 40
  for (let r = 0; r * per < n; r++) {
    let h = 0
    schema.tables.slice(r * per, r * per + per).forEach((t, i) => {
      t.x = colX[i]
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
    for (const c of t.cols) if (c.values?.length) lines.push(`  CONSTRAINT ${Q(valuesCheckName(t, c))} CHECK (${Q(c.name)} IN (${c.values.map(sqlString).join(', ')}))`)
    for (const k of t.checks || []) if (k.expr) lines.push(`  CONSTRAINT ${Q(checkName(t, k))} CHECK (${k.expr})`)
    const keyCols = (k) => k.cols.map((x) => ({ c: findCol(t, x.c), desc: x.desc })).filter((x) => x.c)
    for (const k of t.keys || []) {
      const kc = keyCols(k)
      if (!kc.length) continue
      if (k.kind === 'uq') lines.push(`  CONSTRAINT ${Q(keyName(t, k))} UNIQUE (${kc.map((x) => Q(x.c.name)).join(', ')})`)
      else idx.push(`CREATE INDEX ${Q(keyName(t, k))} ON ${Q(t.name)} (${kc.map((x) => Q(x.c.name) + (x.desc ? ' DESC' : '')).join(', ')});`)
    }
    for (const { r, cols, rcs } of relations(schema).filter((x) => x.t === t)) {
      const del = cols[0].del && cols[0].del !== 'NO ACTION' ? ' ON DELETE ' + cols[0].del : ''
      const names = cols.map((x) => x.name).join('_')
      const fk = `CONSTRAINT ${Q(ident('fk_' + t.name + '_' + names))} FOREIGN KEY (${cols.map((x) => Q(x.name)).join(', ')}) REFERENCES ${Q(r.name)} (${rcs.map((x) => Q(x.name)).join(', ')})${del}`
      if (dialect === 'lite' || done.has(r.id) || r.id === t.id) lines.push('  ' + fk)
      else later.push(`ALTER TABLE ${Q(t.name)} ADD ${fk};`)
      const ids = cols.map((x) => x.id)
      const coveredByPk = ids.every((id, i) => pks[i] && pks[i].id === id)
      const coveredByIdx = (t.keys || []).some((k) => k.kind === 'idx' && ids.every((id, i) => k.cols[i] && k.cols[i].c === id))
      if (schema.fkIdx && !isUniqueSet(t, ids) && !coveredByPk && !coveredByIdx) idx.push(`CREATE INDEX ${Q(ident('idx_' + t.name + '_' + names))} ON ${Q(t.name)} (${cols.map((x) => Q(x.name)).join(', ')});`)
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
  for (const { t, cols, r, one, required } of relations(schema)) o += `  ${s(r.name)} ${required ? '||' : '|o'}--${one ? 'o|' : 'o{'} ${s(t.name)} : "${s(cols.map((x) => x.name).join('_'))}"\n`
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
const names = (s) => s.split(',').map((x) => unq(x.trim().split(/\s+/)[0])).filter(Boolean)

/** Texto dentro dos parênteses que abrem em s[open], respeitando aninhamento e strings; null se não fechar. */
function inner(s, open) {
  if (s[open] !== '(') return null
  let d = 0
  let q = false
  for (let j = open; j < s.length; j++) {
    const ch = s[j]
    if (ch === "'") q = !q
    else if (!q && ch === '(') d++
    else if (!q && ch === ')' && --d === 0) return s.slice(open + 1, j)
  }
  return null
}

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
    const t = { id: nid('t'), name: lastName(m[1]), jn: false, x: 0, y: 0, cols: [], keys: [], checks: [] }
    const rawChecks = [] // [{ name, expr }] processados depois das colunas
    tables.push(t)
    by[t.name.toLowerCase()] = t
    const find = (n) => t.cols.find((c) => c.name.toLowerCase() === unq(n).toLowerCase())
    for (const part of splitTop(body)) {
      const p = part.trim()
      if (!p) continue
      let mm
      if ((mm = p.match(/^(?:constraint\s+\S+\s+)?primary\s+key\s*\(([^)]*)\)/i))) { mm[1].split(',').forEach((n) => { const c = find(n); if (c) { c.pk = true; c.nn = true } }); continue }
      if ((mm = p.match(new RegExp('^(?:constraint\\s+\\S+\\s+)?foreign\\s+key\\s*\\(([^)]*)\\)\\s*references\\s+' + ID + '\\s*\\(([^)]*)\\)([\\s\\S]*)$', 'i')))) { pend.push([t, names(mm[1]), lastName(mm[2]), names(mm[3]), mm[4]]); continue }
      if ((mm = p.match(/^(?:constraint\s+\S+\s+)?unique\s*(?:key|index)?\s*\S*?\s*\(([^)]*)\)/i))) { const cs = names(mm[1]).map(find); if (cs.every(Boolean)) setUnique(t, cs.map((c) => c.id), true); continue }
      if ((mm = p.match(/^(?:constraint\s+(\S+)\s+)?check\s*\(/i))) { const e = inner(p, p.indexOf('(', mm[0].length - 1)); if (e != null) rawChecks.push({ name: mm[1] ? unq(mm[1]) : '', expr: e }); continue }
      if (/^(key|index|check|constraint|fulltext|spatial|exclude|like)\b/i.test(p)) continue
      const cm = p.match(/^(`[^`]+`|"[^"]+"|\[[^\]]+\]|\S+)\s+([\s\S]*)$/)
      if (!cm) continue
      const tm = cm[2].match(/^([a-z_][\w]*(?:\s+(?:varying|precision|unsigned))?(?:\s*\([^)]*\))?(?:\s+with(?:out)?\s+time\s+zone)?)([\s\S]*)$/i)
      let type = tm ? tm[1] : 'TEXT'
      let rest = tm ? tm[2] : cm[2]
      // CHECK na própria coluna: tira da linha antes de ler NOT NULL, UNIQUE etc. (a expressão pode ter "IS NOT NULL")
      const ck = rest.match(/(?:constraint\s+(\S+)\s+)?check\s*\(/i)
      if (ck) {
        const open = ck.index + ck[0].length - 1
        const e = inner(rest, open)
        if (e != null) {
          rawChecks.push({ name: ck[1] ? unq(ck[1]) : '', expr: e })
          rest = rest.slice(0, ck.index) + rest.slice(open + e.length + 2)
        }
      }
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
      if (rm) pend.push([t, [c.name], lastName(rm[1]), rm[2] ? names(rm[2]) : [], rm[3] || ''])
    }
    // "coluna IN (...)" vira valores permitidos da coluna; o resto vira regra da tabela
    for (const k of rawChecks) {
      const vin = parseInCheck(k.expr)
      const col = vin && find(vin.col)
      if (col && !col.values?.length) col.values = vin.values
      else t.checks.push({ id: nid('k'), name: k.name, expr: k.expr.replace(/\s+/g, ' ').trim() })
    }
  }
  const are = new RegExp('alter\\s+table\\s+(?:only\\s+)?(?:if\\s+exists\\s+)?' + ID + '\\s+add\\s+(?:constraint\\s+\\S+\\s+)?foreign\\s+key\\s*\\(([^)]*)\\)\\s*references\\s+' + ID + '\\s*\\(([^)]*)\\)([^;]*)', 'gi')
  while ((m = are.exec(src))) { const t = by[lastName(m[1]).toLowerCase()]; if (t) pend.push([t, names(m[2]), lastName(m[3]), names(m[4]), m[5]]) }
  const byName = (t, n) => t.cols.find((x) => x.name.toLowerCase() === n.toLowerCase())
  for (const [t, cns, rtn, rcns, rest] of pend) {
    const rt = by[rtn.toLowerCase()]
    if (!rt) continue
    const cs = cns.map((n) => byName(t, n))
    const rcs = rcns.length ? rcns.map((n) => byName(rt, n)) : parentKey(rt)
    if (!cs.length || cs.length !== rcs.length || !cs.every(Boolean) || !rcs.every(Boolean)) continue
    const g = cs.length > 1 ? nid('g') : null
    const dm = rest.match(/on\s+delete\s+(cascade|set\s+null|restrict|no\s+action)/i)
    cs.forEach((c, i) => {
      c.ref = g ? { t: rt.id, c: rcs[i].id, g } : { t: rt.id, c: rcs[i].id }
      if (dm) c.del = dm[1].toUpperCase().replace(/\s+/, ' ')
    })
  }
  // CREATE [UNIQUE] INDEX nome ON tabela (a, b DESC)
  const ire = new RegExp('create\\s+(unique\\s+)?index\\s+(?:if\\s+not\\s+exists\\s+)?' + ID + '\\s+on\\s+' + ID + '\\s*(?:using\\s+\\w+\\s*)?\\(([^)]*)\\)', 'gi')
  while ((m = ire.exec(src))) {
    const t = by[lastName(m[3]).toLowerCase()]
    if (!t) continue
    const parts = m[4].split(',').map((p) => p.trim()).filter(Boolean)
    const cs = parts.map((p) => byName(t, unq(p.split(/\s+/)[0])))
    if (!cs.length || !cs.every(Boolean)) continue
    const ids = cs.map((c) => c.id)
    if (m[1]) { setUnique(t, ids, true); continue }
    // índice que só cobre uma FK já é gerado sozinho ("Índices nas FKs")
    if (relations({ tables }).some((r) => r.t === t && r.cols.length === ids.length && r.cols.every((c, i) => c.id === ids[i]))) continue
    t.keys.push({ id: nid('k'), kind: 'idx', name: lastName(m[2]), cols: cs.map((c, i) => ({ c: c.id, desc: /\sdesc\b/i.test(parts[i]) })) })
  }
  return tables
}
