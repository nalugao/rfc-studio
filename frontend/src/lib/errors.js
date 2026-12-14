import { nid } from './ids.js'

/** Próximo código livre com o prefixo do projeto (ex.: RSV000302 → RSV000303). */
export function nextCode(content) {
  const pre = content.errPrefix || ''
  let max = 0
  let width = 6
  for (const e of content.errors) {
    if (pre && !e.code.startsWith(pre)) continue
    const m = e.code.slice(pre.length).match(/^(\d+)$/)
    if (m) { max = Math.max(max, Number(m[1])); width = m[1].length }
  }
  return pre + String(max + 1).padStart(width, '0')
}

export function newError(content, o = {}) {
  return { id: nid('x'), code: nextCode(content), http: '400', title: '', when: '', ...o }
}

export const errorById = (content, id) => content.errors.find((e) => e.id === id) || null

/** Endpoints cujas saídas usam o erro. */
export const usesOf = (content, id) => content.endpoints.filter((e) => e.outs.some((o) => o.err === id))

/** O código aparece nas regras gerais (ex.: o 401 que vale para todas as rotas). */
export const inGeneralRules = (content, id) => {
  const x = errorById(content, id)
  return !!(x && x.code.trim() && content.authNote.includes(x.code.trim()))
}

export const statusClass = (s) => 'sc s' + (String(s)[0] || '')
