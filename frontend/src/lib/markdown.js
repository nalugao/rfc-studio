import { fmtDate, lines } from './ids.js'
import { KIND } from './model.js'
import { DIALECTS, checkName, findCol, genMermaid, genSQL, keyName, relations } from './schema.js'
import { tablesText } from './usage.js'
import { seqMermaid } from './sequence.js'
import { errorById } from './errors.js'

export const outText = (content, o) => {
  const x = errorById(content, o.err)
  return [o.status, x ? x.code : '', o.when].filter(Boolean).join(' ')
}

const names = (cols) => (cols.length === 1 ? cols[0].name : `(${cols.map((x) => x.name).join(', ')})`)
export const relationText = ({ t, c, cols, r, rcs, one, required }) =>
  `${t.name}.${names(cols)} → ${r.name}.${names(rcs)} · ${one ? '1:1' : 'N:1'} · ${required ? 'obrigatório' : 'opcional'}${c.del !== 'NO ACTION' ? ' · ON DELETE ' + c.del : ''}`

/** A relação em português, do jeito que se lê numa RFC. */
export const relationSentence = ({ t, r, one, required }) =>
  `Cada ${t.name} ${required ? 'pertence a um' : 'pode pertencer a um'} ${r.name}; cada ${r.name} tem ${one ? 'no máximo um' : 'vários'} ${t.name}.`
export const fkText = ({ t, cols, r, rcs }) => `${t.name}.${names(cols)} → ${r.name}.${names(rcs)}`
export const DELETE_TEXT = { 'NO ACTION': 'Bloqueia (NO ACTION)', RESTRICT: 'Bloqueia (RESTRICT)', CASCADE: 'Apaga junto (CASCADE)', 'SET NULL': 'Esvazia a FK (SET NULL)' }

const stripNumber = (l) => l.replace(/^\d+[.)]\s*/, '')
const byCode = (a, b) => a.code.localeCompare(b.code)

/** A RFC inteira em Markdown, com os diagramas em Mermaid (renderiza no GitHub). */
export function toMarkdown(name, content) {
  const r = content.rfc
  const cell = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n+/g, '<br>')
  const L = []
  L.push(`# RFC — ${name}`, '', `**Time:** ${r.team || '—'} · **Data:** ${fmtDate(r.date) || '—'} · **Versão:** ${r.version || '—'} · **Status:** ${r.status}${r.stack ? ` · **Stack:** ${r.stack}` : ''}`, '')
  L.push('## Contextualização', '', '### Entendendo o problema', '', r.problem.trim() || '—', '')
  if (r.guarantees.length) {
    L.push('O serviço precisa sustentar estas garantias:', '')
    r.guarantees.forEach((g) => L.push(`- **${g.title || 'Garantia'}:** ${g.desc}${g.fail ? ` _Se falhar, ${g.fail}_` : ''}`))
    L.push('')
  }
  if (lines(r.outScope).length) { L.push('**Fora do escopo desta entrega:**', ''); lines(r.outScope).forEach((l) => L.push('- ' + l)); L.push('') }
  L.push('### Explicando a solução de forma macro', '', r.solution.trim() || '—', '')
  if (r.alternatives.length) { L.push('**Alternativas descartadas:**', ''); r.alternatives.forEach((a) => L.push(`- **${a.alt}:** ${a.why}`)); L.push('') }

  L.push('## Implementação', '', '### Rotas', '')
  if (content.endpoints.length) {
    L.push('| Método | Caminho | O que faz | Entrada | Saídas (status e quando) |', '|---|---|---|---|---|')
    content.endpoints.forEach((e) =>
      L.push(`| ${e.method} | \`${cell(e.path)}\` | ${cell(e.does)}${e.auth === 'open' ? ' (aberta, sem token)' : ''}${tablesText(content, e) ? ' — ' + cell(tablesText(content, e)) : ''} | ${cell(e.input) || '—'} | ${cell(e.outs.map((o) => outText(content, o)).join('; ')) || '—'} |`),
    )
    L.push('')
  }
  if (content.authNote.trim()) L.push(content.authNote.trim(), '')

  L.push('### Banco de dados', '')
  if (content.schema.tables.length) {
    L.push('```mermaid', genMermaid(content.schema).trimEnd(), '```', '')
    const rels = relations(content.schema)
    if (rels.length) {
      L.push('**Relacionamentos:**', '', '| Relação | Chave estrangeira | Tipo | Ao apagar o registro pai |', '|---|---|---|---|')
      rels.forEach((x) => L.push(`| ${cell(relationSentence(x))} | \`${cell(fkText(x))}\` | ${x.one ? '1:1' : '1:N'} | ${DELETE_TEXT[x.c.del] || x.c.del} |`))
      L.push('')
    }
    const keys = content.schema.tables.flatMap((t) => (t.keys || []).map((k) => `${k.kind === 'uq' ? 'UNIQUE' : 'Índice'} \`${keyName(t, k)}\` em ${t.name} (${k.cols.map((x) => (findCol(t, x.c)?.name || '?') + (x.desc ? ' DESC' : '')).join(', ')})`))
    const rules = content.schema.tables.flatMap((t) => [
      ...t.cols.filter((c) => c.values?.length).map((c) => `\`${t.name}.${c.name}\` só aceita ${c.values.map((v) => '`' + v + '`').join(', ')}`),
      ...(t.checks || []).map((k) => `Em \`${t.name}\`: \`${k.expr}\` (${checkName(t, k)})`),
    ])
    if (rules.length) { L.push('**Regras dos dados (CHECK):**', ''); rules.forEach((r) => L.push('- ' + r)); L.push('') }
    if (keys.length) { L.push('**Chaves e índices:**', ''); keys.forEach((k) => L.push('- ' + k)); L.push('') }
    L.push(`<details><summary>SQL (${DIALECTS[content.schema.dialect]})</summary>`, '', '```sql', genSQL(content.schema, name), '```', '', '</details>', '')
  }

  L.push('### Fluxos', '')
  content.flows.forEach((f) => {
    L.push(`#### ${f.name || 'Fluxo'} (${KIND[f.kind]})`, '', '```mermaid', seqMermaid(f).trimEnd(), '```', '')
    const ex = lines(f.expl)
    ex.forEach((l, i) => L.push(`${i + 1}. ${stripNumber(l)}`))
    if (ex.length) L.push('')
  })

  L.push('### Catálogo de erros', '')
  if (content.errors.length) {
    L.push('| Código | HTTP | Mensagem | Quando |', '|---|---|---|---|')
    ;[...content.errors].sort(byCode).forEach((x) => L.push(`| \`${cell(x.code)}\` | ${cell(x.http)} | ${cell(x.title)} | ${cell(x.when)} |`))
    L.push('')
  }
  if (content.errFormat.trim()) L.push('Formato da resposta de erro:', '', '```json', content.errFormat.trim(), '```', '')

  L.push('## Principal desafio', '', `**Qual é:** ${r.challenge.what || '—'}`, '', `**Por que é difícil:** ${r.challenge.why || '—'}`, '', `**Como o desenho resolve:** ${r.challenge.how || '—'}`, '')
  return L.join('\n')
}

export { stripNumber, byCode }
