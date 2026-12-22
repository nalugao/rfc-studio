/*
 * Operações sobre o conteúdo de um projeto, por NOME (tabela, coluna, rota, erro, fluxo), para o Claude
 * não precisar lidar com ids. Funções puras: recebem o conteúdo, alteram e devolvem uma mensagem.
 * Reaproveitam as regras do app (relações, chaves compostas, pendências) de frontend/src/lib.
 */
import { nid } from '../frontend/src/lib/ids.js'
import { STACKS, STATUSES, METHODS, DELETE_RULES, KIND } from '../frontend/src/lib/model.js'
import {
  applyRelation, autoLayout, checkName, clearRefs, dropRelation, findCol, groupCols, keyName, newColumn, parentKey,
  pkCols, planRelation, pruneKeys, relations, tableHeight, tableWidth, TABLE_W,
} from '../frontend/src/lib/schema.js'
import { nextCode } from '../frontend/src/lib/errors.js'
import { pruneTableRefs } from '../frontend/src/lib/usage.js'

export class OpsError extends Error {}
const fail = (msg) => { throw new OpsError(msg) }
const norm = (s) => String(s || '').trim().toLowerCase()
const names = (xs) => xs.map((x) => x.name).join(', ') || 'nenhuma'

/* ---------- busca por nome ---------- */
export function table(content, name) {
  const t = content.schema.tables.find((x) => norm(x.name) === norm(name))
  return t || fail(`Tabela "${name}" não existe. Tabelas: ${names(content.schema.tables)}.`)
}
function column(t, name) {
  return t.cols.find((c) => norm(c.name) === norm(name)) || fail(`Coluna "${name}" não existe em ${t.name}. Colunas: ${names(t.cols)}.`)
}
const epLabel = (e) => `${e.method} ${e.path}`
function parseEp(s) {
  const m = String(s || '').trim().match(/^([A-Za-z]+)\s+(\S+)$/)
  return m ? { method: m[1].toUpperCase(), path: m[2] } : fail(`Use o formato "MÉTODO /caminho" (ex.: "POST /bookings"), recebi "${s}".`)
}
export function endpoint(content, label) {
  const { method, path } = parseEp(label)
  return content.endpoints.find((e) => e.method === method && e.path === path) || fail(`Endpoint "${label}" não existe. Endpoints: ${content.endpoints.map(epLabel).join(', ') || 'nenhum'}.`)
}
function errorByCode(content, code) {
  return content.errors.find((x) => norm(x.code) === norm(code)) || fail(`Erro "${code}" não está no catálogo. Crie com salvar_erro antes. Códigos: ${content.errors.map((x) => x.code).join(', ') || 'nenhum'}.`)
}

/* ---------- contexto ---------- */
const lines = (v) => (Array.isArray(v) ? v.join('\n') : String(v ?? ''))
export function updateContext(content, p) {
  const r = content.rfc
  const changed = []
  for (const k of ['team', 'date', 'version', 'problem', 'solution']) if (p[k] !== undefined) { r[k] = lines(p[k]); changed.push(k) }
  if (p.status !== undefined) { if (!STATUSES.includes(p.status)) fail(`Status deve ser um de: ${STATUSES.join(', ')}.`); r.status = p.status; changed.push('status') }
  if (p.stack !== undefined) { r.stack = STACKS.includes(p.stack) || !p.stack ? p.stack : 'Outra'; changed.push('stack') }
  if (p.outOfScope !== undefined) { r.outScope = lines(p.outOfScope); changed.push('fora do escopo') }
  if (p.guarantees !== undefined) { r.guarantees = p.guarantees.map((g) => ({ id: nid('g'), title: g.title || '', desc: g.description || '', fail: g.ifFails || '' })); changed.push('garantias') }
  if (p.alternatives !== undefined) { r.alternatives = p.alternatives.map((a) => ({ id: nid('a'), alt: a.alternative || '', why: a.whyNot || '' })); changed.push('alternativas') }
  if (p.challenge !== undefined) { r.challenge = { what: p.challenge.what || '', why: p.challenge.why || '', how: p.challenge.how || '' }; changed.push('desafio') }
  if (p.authNote !== undefined) { content.authNote = lines(p.authNote); changed.push('regras gerais') }
  if (p.errorPrefix !== undefined) { content.errPrefix = p.errorPrefix; changed.push('prefixo de erro') }
  if (p.errorFormat !== undefined) { content.errFormat = typeof p.errorFormat === 'string' ? p.errorFormat : JSON.stringify(p.errorFormat, null, 2); changed.push('formato de erro') }
  if (!changed.length) fail('Nada para mudar: informe pelo menos um campo.')
  return `Contexto atualizado: ${changed.join(', ')}.`
}

/* ---------- tabelas ---------- */
function place(schema, t) {
  const i = schema.tables.length - 1
  const x = 40 + (i % 3) * (TABLE_W + 60)
  const below = schema.tables.filter((o) => o !== t && o.x < x + tableWidth(t) && o.x + tableWidth(o) > x)
  t.x = x
  t.y = below.length ? Math.max(...below.map((o) => o.y + tableHeight(o))) + 60 : 40
}

export function saveTable(content, { name, renameTo, columns = [], removeColumns = [] }) {
  const schema = content.schema
  let t = schema.tables.find((x) => norm(x.name) === norm(name))
  const created = !t
  if (!t && !columns.length) fail(`Tabela "${name}" não existe. Para criar, envie columns. Tabelas: ${names(schema.tables)}.`)
  if (!t) {
    t = { id: nid('t'), name: name.trim(), jn: false, x: 0, y: 0, cols: [], keys: [] }
    schema.tables.push(t)
    place(schema, t)
  }
  if (renameTo) {
    if (schema.tables.some((x) => x !== t && norm(x.name) === norm(renameTo))) fail(`Já existe uma tabela "${renameTo}".`)
    t.name = renameTo.trim()
  }
  for (const spec of columns) {
    if (!spec.name) fail('Toda coluna precisa de name.')
    let c = spec.from ? column(t, spec.from) : t.cols.find((x) => norm(x.name) === norm(spec.name))
    if (!c) {
      c = newColumn(spec.name.trim(), spec.type || 'VARCHAR(255)')
      t.cols.push(c)
    }
    c.name = spec.name.trim()
    if (spec.type !== undefined) c.type = spec.type.trim().toUpperCase()
    for (const [k, f] of [['pk', 'pk'], ['notNull', 'nn'], ['unique', 'uq'], ['autoIncrement', 'ai']]) if (spec[k] !== undefined) c[f] = !!spec[k]
    if (spec.default !== undefined) c.def = spec.default === null ? '' : String(spec.default)
    if (spec.note !== undefined) c.note = spec.note
    if (spec.allowedValues !== undefined) c.values = [...new Set((spec.allowedValues || []).map((v) => String(v).trim()).filter(Boolean))]
    if (c.pk || c.ai) c.nn = true
  }
  for (const n of removeColumns) {
    const c = column(t, n)
    dropRelation(t, c.id)
    t.cols = t.cols.filter((x) => x !== c)
    clearRefs(schema, (r) => r.t === t.id && r.c === c.id)
  }
  pruneKeys(schema)
  if (!t.cols.length) fail(`A tabela ${t.name} ficaria sem colunas.`)
  return `${created ? 'Tabela criada' : 'Tabela atualizada'}: ${t.name} (${t.cols.map((c) => c.name + (c.pk ? ' PK' : '')).join(', ')}).`
}

export function removeTable(content, name) {
  const t = table(content, name)
  content.schema.tables = content.schema.tables.filter((x) => x !== t)
  clearRefs(content.schema, (r) => r.t === t.id)
  pruneTableRefs(content)
  return `Tabela ${t.name} removida (dá para voltar pelo histórico de versões no app).`
}

export function layout(content) {
  autoLayout(content.schema, 1200)
  return 'Tabelas organizadas em grade no canvas.'
}

/* ---------- relações ---------- */
const REL = { '1N': '1N', '1:N': '1N', '11': '11', '1:1': '11', NN: 'NN', 'N:N': 'NN' }
export function addRelation(content, { parent, child, type = '1N', required = true, onDelete = 'NO ACTION', childColumns }) {
  const P = table(content, parent)
  const C = table(content, child)
  const kind = REL[String(type).toUpperCase()] || fail('type deve ser 1:N, 1:1 ou N:N.')
  const del = String(onDelete).toUpperCase()
  if (!DELETE_RULES.includes(del)) fail(`onDelete deve ser um de: ${DELETE_RULES.join(', ')}.`)
  const dlg = { mode: 'new', a: P.id, b: C.id, type: kind, req: kind === 'NN' ? true : !!required, del: kind === 'NN' ? 'CASCADE' : del }
  if (kind !== 'NN' && childColumns?.length) {
    const key = parentKey(P)
    if (childColumns.length !== key.length) fail(`A chave de ${P.name} tem ${key.length} coluna(s) (${names(key)}); informe ${key.length} nome(s) em childColumns, na mesma ordem.`)
    dlg.names = Object.fromEntries(key.map((pc, i) => [pc.id, childColumns[i]]))
  }
  const plan = planRelation(content.schema, dlg)
  if (plan.err) fail(plan.err)
  if (kind !== 'NN') {
    const ids = plan.parts.map((x) => x.cc?.id).filter(Boolean)
    if (ids.length && relations(content.schema).some((r) => r.t === C && r.cols.some((c) => ids.includes(c.id)))) fail(`Já existe uma FK usando ${plan.parts.map((x) => x.name).join(', ')} em ${C.name}. Remova antes com remover_relacao.`)
  }
  const res = applyRelation(content.schema, dlg)
  if (kind === 'NN') place(content.schema, content.schema.tables[content.schema.tables.length - 1])
  return res.message + '.'
}

export function removeRelation(content, { child, column: col }) {
  const t = table(content, child)
  const c = column(t, col)
  if (!c.ref) fail(`${t.name}.${c.name} não é chave estrangeira.`)
  const cols = groupCols(t, c)
  dropRelation(t, c.id)
  return `Relação removida (as colunas ${cols.map((x) => x.name).join(', ')} continuam em ${t.name}).`
}

/* ---------- UNIQUE e índices ---------- */
export function saveKey(content, { table: tn, kind, columns, name = '' }) {
  const t = table(content, tn)
  const k = { uq: 'uq', unique: 'uq', idx: 'idx', index: 'idx' }[norm(kind)] || fail('kind deve ser "unique" ou "index".')
  if (!columns?.length) fail('Informe pelo menos uma coluna.')
  const cols = columns.map((s) => {
    const [n, dir] = String(s).trim().split(/\s+/)
    return { c: column(t, n).id, desc: k === 'idx' && norm(dir) === 'desc' }
  })
  t.keys = t.keys || []
  const existing = name && t.keys.find((x) => norm(keyName(t, x)) === norm(name))
  if (existing) Object.assign(existing, { kind: k, cols })
  else t.keys.push({ id: nid('k'), kind: k, name: name.trim(), cols })
  const saved = existing || t.keys[t.keys.length - 1]
  return `${k === 'uq' ? 'UNIQUE' : 'Índice'} ${keyName(t, saved)} em ${t.name} (${columns.join(', ')}).`
}

export function removeKey(content, { table: tn, name }) {
  const t = table(content, tn)
  const k = (t.keys || []).find((x) => norm(keyName(t, x)) === norm(name)) || fail(`Não há UNIQUE ou índice "${name}" em ${t.name}. Existentes: ${(t.keys || []).map((x) => keyName(t, x)).join(', ') || 'nenhum'}.`)
  t.keys = t.keys.filter((x) => x !== k)
  return `${keyName(t, k)} removido de ${t.name}.`
}

/* ---------- regras CHECK ---------- */
export function saveCheck(content, { table: tn, expression, name = '' }) {
  const t = table(content, tn)
  const expr = String(expression || '').trim() || fail('Informe expression, ex.: "name IS NOT NULL OR description IS NOT NULL".')
  if (expr.includes(';')) fail('A expressão não pode ter ponto e vírgula.')
  t.checks = t.checks || []
  const existing = name && t.checks.find((k) => norm(checkName(t, k)) === norm(name))
  if (existing) existing.expr = expr
  else t.checks.push({ id: nid('k'), name: name.trim(), expr })
  const k = existing || t.checks[t.checks.length - 1]
  return `Regra ${checkName(t, k)} em ${t.name}: CHECK (${expr}).`
}

export function removeCheck(content, { table: tn, name }) {
  const t = table(content, tn)
  const k = (t.checks || []).find((x) => norm(checkName(t, x)) === norm(name)) || fail(`Não há regra "${name}" em ${t.name}. Regras: ${(t.checks || []).map((x) => checkName(t, x)).join(', ') || 'nenhuma'}.`)
  t.checks = t.checks.filter((x) => x !== k)
  return `Regra ${checkName(t, k)} removida de ${t.name}.`
}

/* ---------- erros ---------- */
export function saveError(content, { code, http, title, when }) {
  let x = code ? content.errors.find((e) => norm(e.code) === norm(code)) : null
  const created = !x
  if (!x) {
    x = { id: nid('x'), code: (code || nextCode(content)).trim(), http: '400', title: '', when: '' }
    content.errors.push(x)
  }
  if (http !== undefined) x.http = String(http)
  if (title !== undefined) x.title = title
  if (when !== undefined) x.when = when
  return `${created ? 'Erro criado' : 'Erro atualizado'}: ${x.code} (${x.http}) ${x.title}.`
}

export function removeError(content, code) {
  const x = errorByCode(content, code)
  content.errors = content.errors.filter((e) => e !== x)
  for (const e of content.endpoints) for (const o of e.outs) if (o.err === x.id) o.err = ''
  return `Erro ${x.code} removido do catálogo.`
}

/* ---------- endpoints ---------- */
const OPS = { r: 'r', le: 'r', 'lê': 'r', read: 'r', w: 'w', grava: 'w', write: 'w', rw: 'rw', 'lê e grava': 'rw', 'le e grava': 'rw', readwrite: 'rw' }
export function saveEndpoint(content, p) {
  const method = String(p.method || '').toUpperCase()
  if (!METHODS.includes(method)) fail(`method deve ser um de: ${METHODS.join(', ')}.`)
  const path = String(p.path || '').trim() || fail('Informe path.')
  let e = content.endpoints.find((x) => x.method === method && x.path === path)
  const created = !e
  if (!e) {
    e = { id: nid('e'), method, path, does: '', auth: 'token', input: '', tables: [], outs: [] }
    content.endpoints.push(e)
  }
  if (p.newMethod) e.method = String(p.newMethod).toUpperCase()
  if (p.newPath) e.path = p.newPath.trim()
  if (p.does !== undefined) e.does = p.does
  if (p.input !== undefined) e.input = p.input
  if (p.auth !== undefined) e.auth = p.auth === 'open' || p.auth === false ? 'open' : 'token'
  if (p.tables !== undefined) {
    e.tables = p.tables.map((u) => ({ t: table(content, u.table).id, op: OPS[norm(u.access)] || fail(`access de ${u.table} deve ser "read", "write" ou "readwrite".`) }))
  }
  if (p.outputs !== undefined) {
    e.outs = p.outputs.map((o) => {
      const x = o.errorCode ? errorByCode(content, o.errorCode) : null
      return { id: nid('o'), status: String(o.status || x?.http || ''), err: x ? x.id : '', when: o.when || '' }
    })
  }
  return `${created ? 'Endpoint criado' : 'Endpoint atualizado'}: ${epLabel(e)}.`
}

export function removeEndpoint(content, label) {
  const e = endpoint(content, label)
  content.endpoints = content.endpoints.filter((x) => x !== e)
  for (const f of content.flows) if (f.ep === e.id) f.ep = ''
  return `Endpoint ${epLabel(e)} removido.`
}

/* ---------- fluxos ---------- */
const STEP = { msg: 'msg', call: 'msg', chamada: 'msg', ret: 'ret', return: 'ret', resposta: 'ret', self: 'self', interno: 'self', note: 'note', nota: 'note', opt: 'opt', alt: 'alt', loop: 'loop', else: 'else', 'senão': 'else', end: 'end', fim: 'end' }
const FKIND = { feliz: 'feliz', happy: 'feliz', falha: 'falha', failure: 'falha', error: 'falha', alt: 'alt', alternativo: 'alt', alternative: 'alt' }
export function saveFlow(content, p) {
  const name = String(p.name || '').trim() || fail('Informe name.')
  let f = content.flows.find((x) => norm(x.name) === norm(name))
  const created = !f
  if (!f) {
    f = { id: nid('f'), name, kind: 'feliz', ep: '', parts: [], steps: [], expl: '' }
    content.flows.push(f)
  }
  if (p.renameTo) f.name = p.renameTo.trim()
  if (p.kind !== undefined) f.kind = FKIND[norm(p.kind)] || fail(`kind deve ser: ${Object.keys(KIND).join(', ')}.`)
  if (p.endpoint !== undefined) f.ep = p.endpoint ? endpoint(content, p.endpoint).id : ''
  const part = (n) => {
    if (!n) return ''
    let x = f.parts.find((q) => norm(q.name) === norm(n))
    if (!x) { x = { id: nid('q'), name: n.trim() }; f.parts.push(x) }
    return x.id
  }
  if (p.participants !== undefined) {
    const keep = f.parts
    f.parts = []
    for (const n of p.participants) {
      const old = keep.find((q) => norm(q.name) === norm(n))
      f.parts.push(old || { id: nid('q'), name: n.trim() })
    }
  }
  if (p.steps !== undefined) {
    f.steps = p.steps.map((s) => {
      const k = STEP[norm(s.kind)] || fail(`kind do passo deve ser: call, return, self, note, opt, alt, loop, else, end (recebi "${s.kind}").`)
      return { id: nid('s'), k, f: part(s.from), t: k === 'msg' || k === 'ret' || k === 'note' ? part(s.to) : '', x: s.text || '' }
    })
  }
  if (p.explanation !== undefined) f.expl = lines(p.explanation)
  return `${created ? 'Fluxo criado' : 'Fluxo atualizado'}: ${f.name} (${f.steps.length} passos).`
}

export function removeFlow(content, name) {
  const f = content.flows.find((x) => norm(x.name) === norm(name)) || fail(`Fluxo "${name}" não existe. Fluxos: ${content.flows.map((x) => x.name).join(', ') || 'nenhum'}.`)
  content.flows = content.flows.filter((x) => x !== f)
  return `Fluxo ${f.name} removido.`
}

/* ---------- visão compacta para o Claude ---------- */
export function summary(name, content) {
  const tname = (id) => content.schema.tables.find((t) => t.id === id)?.name
  const r = content.rfc
  return {
    name,
    context: {
      team: r.team, date: r.date, version: r.version, status: r.status, stack: r.stack || null,
      problem: r.problem, outOfScope: r.outScope,
      guarantees: r.guarantees.map((g) => ({ title: g.title, description: g.desc, ifFails: g.fail })),
      solution: r.solution,
      alternatives: r.alternatives.map((a) => ({ alternative: a.alt, whyNot: a.why })),
      challenge: r.challenge,
      authNote: content.authNote, errorPrefix: content.errPrefix, errorFormat: content.errFormat,
    },
    database: {
      dialect: content.schema.dialect,
      tables: content.schema.tables.map((t) => ({
        name: t.name,
        ...(t.jn ? { junction: true } : {}),
        columns: t.cols.map((c) => [c.name, c.type, c.pk && 'PK', (c.nn || c.pk) && 'NOT NULL', c.uq && 'UNIQUE', c.ai && 'AUTO', c.def && 'DEFAULT ' + c.def, c.values?.length && `IN (${c.values.join(', ')})`].filter(Boolean).join(' ') + (c.note ? ` — ${c.note}` : '')),
        ...((t.checks || []).length ? { checks: t.checks.map((k) => `${checkName(t, k)}: ${k.expr}`) } : {}),
        ...(pkCols(t).length > 1 ? { primaryKey: pkCols(t).map((c) => c.name) } : {}),
        ...((t.keys || []).length ? { keys: t.keys.map((k) => `${k.kind === 'uq' ? 'UNIQUE' : 'INDEX'} ${keyName(t, k)} (${k.cols.map((x) => (findCol(t, x.c)?.name || '?') + (x.desc ? ' DESC' : '')).join(', ')})`) } : {}),
      })),
      relations: relations(content.schema).map((x) => `${x.t.name}(${x.cols.map((c) => c.name).join(', ')}) → ${x.r.name}(${x.rcs.map((c) => c.name).join(', ')}) ${x.one ? '1:1' : 'N:1'}${x.required ? '' : ' opcional'}${x.c.del !== 'NO ACTION' ? ' ON DELETE ' + x.c.del : ''}`),
    },
    endpoints: content.endpoints.map((e) => ({
      endpoint: epLabel(e),
      auth: e.auth === 'open' ? 'aberta' : 'token',
      does: e.does, input: e.input,
      tables: e.tables.map((u) => `${tname(u.t)}: ${{ r: 'read', w: 'write', rw: 'readwrite' }[u.op]}`),
      outputs: e.outs.map((o) => [o.status, content.errors.find((x) => x.id === o.err)?.code, o.when].filter(Boolean).join(' ')),
    })),
    errors: content.errors.map((x) => `${x.code} ${x.http} ${x.title}${x.when ? ' — ' + x.when : ''}`),
    flows: content.flows.map((f) => ({
      name: f.name, kind: f.kind,
      endpoint: content.endpoints.find((e) => e.id === f.ep) ? epLabel(content.endpoints.find((e) => e.id === f.ep)) : null,
      participants: f.parts.map((q) => q.name),
      steps: f.steps.map((s) => {
        const pn = (id) => f.parts.find((q) => q.id === id)?.name || ''
        return [s.k, pn(s.f), s.t && '→ ' + pn(s.t), s.x && `: ${s.x}`].filter(Boolean).join(' ')
      }),
      explanation: f.expl,
    })),
  }
}
