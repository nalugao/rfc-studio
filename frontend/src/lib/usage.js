/* Quais tabelas cada endpoint lê e grava. ep.tables = [{ t: tableId, op: 'r' | 'w' | 'rw' }] */
export const OPS = { r: 'lê', w: 'grava', rw: 'lê e grava' }
const CYCLE = ['', 'r', 'w', 'rw']
export const nextOp = (op) => CYCLE[(CYCLE.indexOf(op || '') + 1) % CYCLE.length]
export const opOf = (ep, tid) => ep.tables?.find((x) => x.t === tid)?.op || ''

/** Rotas que usam a tabela: [{ ep, op }]. */
export const usesOfTable = (content, tid) => content.endpoints.flatMap((ep) => { const op = opOf(ep, tid); return op ? [{ ep, op }] : [] })

/** Texto curto para o documento: "Lê: room · Grava: booking". */
export function tablesText(content, ep) {
  const name = (id) => content.schema.tables.find((t) => t.id === id)?.name
  const pick = (f) => ep.tables.filter((x) => x.op.includes(f)).map((x) => name(x.t)).filter(Boolean)
  return [pick('r').length && 'Lê: ' + pick('r').join(', '), pick('w').length && 'Grava: ' + pick('w').join(', ')].filter(Boolean).join(' · ')
}

/** Tira das rotas as tabelas que não existem mais (depois de excluir ou importar). */
export function pruneTableRefs(content) {
  const ids = new Set(content.schema.tables.map((t) => t.id))
  for (const e of content.endpoints) e.tables = e.tables.filter((x) => ids.has(x.t))
}
