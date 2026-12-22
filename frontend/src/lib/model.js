import { nid, today } from './ids.js'

export const KIND = { feliz: 'Caminho feliz', falha: 'Falha', alt: 'Alternativo' }
export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
export const STATUSES = ['Rascunho', 'Em revisão', 'Aprovado', 'Implementado']
export const STACKS = ['Java / Spring Boot', 'Kotlin / Spring Boot', 'Python / FastAPI', 'Python / Django', 'Node / NestJS', 'Node / Express', 'Go', 'C# / .NET', 'Outra']
export const DELETE_RULES = ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL']

const str = (v, d = '') => (v == null ? d : String(v))
const arr = (v) => (Array.isArray(v) ? v : [])

export function normColumn(c) {
  return {
    id: str(c.id) || nid('c'),
    name: str(c.name),
    type: str(c.type, 'TEXT'),
    pk: !!c.pk,
    nn: !!c.nn,
    uq: !!c.uq,
    ai: !!c.ai,
    def: str(c.def),
    note: str(c.note),
    values: [...new Set(arr(c.values).map((v) => String(v ?? '').trim()).filter(Boolean))],
    del: DELETE_RULES.includes(c.del) ? c.del : 'NO ACTION',
    ref: c.ref && c.ref.t && c.ref.c ? { t: String(c.ref.t), c: String(c.ref.c), ...(c.ref.g ? { g: String(c.ref.g) } : {}) } : null,
  }
}

export function normSchema(s = {}) {
  return {
    dialect: ['pg', 'my', 'lite'].includes(s.dialect) ? s.dialect : 'pg',
    fkIdx: s.fkIdx !== false,
    tables: arr(s.tables).map((t, i) => ({
      id: str(t.id) || nid('t'),
      name: str(t.name, 'tabela_' + (i + 1)),
      jn: !!t.jn,
      x: Number(t.x) || 40 + i * 30,
      y: Number(t.y) || 40 + i * 30,
      ...(Number(t.w) >= 220 && Number(t.w) <= 640 ? { w: Math.round(Number(t.w)) } : {}),
      cols: arr(t.cols).map(normColumn),
      checks: arr(t.checks).filter((k) => k && str(k.expr).trim()).map((k) => ({ id: str(k.id) || nid('k'), name: str(k.name).trim(), expr: str(k.expr).trim() })),
      keys: arr(t.keys)
        .map((k) => ({
          id: str(k.id) || nid('k'),
          kind: k.kind === 'idx' ? 'idx' : 'uq',
          name: str(k.name),
          cols: arr(k.cols).filter((x) => x && x.c).map((x) => ({ c: String(x.c), desc: !!x.desc })),
        }))
        .filter((k) => k.cols.length),
    })),
  }
}

export function normFlow(f) {
  return {
    id: str(f.id) || nid('f'),
    name: str(f.name),
    kind: KIND[f.kind] ? f.kind : 'feliz',
    ep: str(f.ep),
    parts: arr(f.parts).map((p) => ({ id: str(p.id) || nid('q'), name: str(p.name) })),
    steps: arr(f.steps).map((s) => ({ id: str(s.id) || nid('s'), k: str(s.k, 'msg'), f: str(s.f), t: str(s.t), x: str(s.x) })),
    expl: str(f.expl),
  }
}

/**
 * Normaliza o conteúdo de um projeto. Aceita também o JSON exportado pela versão
 * artifact do RFC Studio (que traz id/name/folder no mesmo objeto).
 */
export function normContent(d = {}) {
  const r = d.rfc || {}
  return {
    schemaVersion: 1,
    rfc: {
      team: str(r.team),
      date: str(r.date, today()),
      version: str(r.version, '1.0'),
      status: STATUSES.includes(r.status) ? r.status : 'Rascunho',
      stack: str(r.stack),
      problem: str(r.problem),
      guarantees: arr(r.guarantees).map((g) => ({ id: str(g.id) || nid('g'), title: str(g.title), desc: str(g.desc), fail: str(g.fail) })),
      outScope: str(r.outScope),
      solution: str(r.solution),
      alternatives: arr(r.alternatives).map((a) => ({ id: str(a.id) || nid('a'), alt: str(a.alt), why: str(a.why) })),
      challenge: { what: str(r.challenge?.what), why: str(r.challenge?.why), how: str(r.challenge?.how) },
    },
    schema: normSchema(d.schema),
    authNote: str(d.authNote),
    endpoints: arr(d.endpoints).map((e) => ({
      id: str(e.id) || nid('e'),
      method: METHODS.includes(e.method) ? e.method : 'GET',
      path: str(e.path, '/'),
      does: str(e.does),
      auth: e.auth === 'open' ? 'open' : 'token',
      input: str(e.input),
      tables: arr(e.tables).filter((x) => x && x.t && ['r', 'w', 'rw'].includes(x.op)).map((x) => ({ t: String(x.t), op: x.op })),
      outs: arr(e.outs).map((o) => ({ id: str(o.id) || nid('o'), status: str(o.status), err: str(o.err), when: str(o.when) })),
    })),
    errPrefix: str(d.errPrefix, 'ERR'),
    errFormat: str(d.errFormat, '{\n  "code": "ERR000001",\n  "message": "Descrição legível do erro"\n}'),
    errors: arr(d.errors).map((e) => ({ id: str(e.id) || nid('x'), code: str(e.code), http: str(e.http), title: str(e.title), when: str(e.when) })),
    flows: arr(d.flows).map(normFlow),
  }
}

export const emptyContent = () => normContent({})
