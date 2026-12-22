import { errorById, inGeneralRules, usesOf } from './errors.js'
import { defaultLiteral, relationIssue, relations } from './schema.js'

/**
 * Pendências antes do código. Cada item diz em qual aba resolver.
 * tab: contexto | banco | endpoints | fluxos | erros
 */
export function checks(content) {
  const out = []
  const r = content.rfc
  const add = (tab, msg, fix) => out.push(fix ? { tab, msg, fix } : { tab, msg })
  if (!r.problem.trim()) add('contexto', 'Descreva o problema em Contexto')
  if (!r.guarantees.length) add('contexto', 'Liste as garantias que o serviço precisa sustentar')
  if (!r.solution.trim()) add('contexto', 'Explique a solução de forma macro')
  if (!r.challenge.what.trim()) add('contexto', 'Defina o principal desafio')
  if (!content.schema.tables.length) add('banco', 'Modele as tabelas do banco')
  for (const t of content.schema.tables) if (!t.cols.some((c) => c.pk)) add('banco', `Tabela ${t.name} sem chave primária`)
  for (const t of content.schema.tables) {
    for (const c of t.cols) {
      const d = defaultLiteral(c)
      if (c.values?.length && d !== null && !c.values.includes(d)) add('banco', `${t.name}.${c.name}: o DEFAULT '${d}' não está nos valores permitidos (${c.values.join(', ')})`)
    }
  }
  for (const rel of relations(content.schema)) {
    const issue = relationIssue(rel)
    if (issue) add('banco', issue.msg, issue.fixable ? { tid: rel.t.id, cid: rel.c.id } : null)
  }
  if (!content.endpoints.length) add('endpoints', 'Liste os endpoints')
  // Só cobra o vínculo tabela ↔ rota depois que o projeto começou a usá-lo
  if (content.endpoints.some((e) => e.tables.length)) {
    const ids = new Set(content.schema.tables.map((t) => t.id))
    for (const t of content.schema.tables) if (!t.jn && !content.endpoints.some((e) => e.tables.some((x) => x.t === t.id))) add('endpoints', `Tabela ${t.name} não é usada por nenhuma rota`)
    for (const e of content.endpoints) if (e.tables.some((x) => !ids.has(x.t))) add('endpoints', `${e.method} ${e.path}: aponta para uma tabela que não existe mais`)
  }
  for (const e of content.endpoints) {
    const id = `${e.method} ${e.path}`
    if (!e.does.trim()) add('endpoints', `${id}: falta a responsabilidade`)
    if (!e.outs.length) add('endpoints', `${id}: nenhuma saída definida`)
    else if (!e.outs.some((o) => /^2/.test(o.status))) add('endpoints', `${id}: falta a saída de sucesso (2xx)`)
    for (const o of e.outs) if (o.err && !errorById(content, o.err)) add('endpoints', `${id}: saída aponta para um erro que não existe mais`)
    if (e.method !== 'GET' && !content.flows.some((f) => f.ep === e.id)) add('fluxos', `${id}: sem fluxo desenhado`)
  }
  const seen = new Set()
  for (const x of content.errors) {
    if (!x.code.trim()) add('erros', 'Há erro sem código no catálogo')
    else if (seen.has(x.code)) add('erros', `Código ${x.code} repetido`)
    seen.add(x.code)
  }
  for (const x of content.errors) if (!usesOf(content, x.id).length && !inGeneralRules(content, x.id)) add('erros', `${x.code || 'Erro sem código'} não é usado por nenhum endpoint`)
  for (const f of content.flows) if (!f.steps.length) add('fluxos', `Fluxo “${f.name || 'sem nome'}” sem passos`)
  return out
}
