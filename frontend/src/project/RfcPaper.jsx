import { fmtDate, lines } from '../lib/ids.js'
import { KIND } from '../lib/model.js'
import { errorById, statusClass } from '../lib/errors.js'
import { checkName, findCol, keyName, relations } from '../lib/schema.js'
import { DELETE_TEXT, byCode, fkText, relationSentence, stripNumber } from '../lib/markdown.js'
import { ErdDiagram } from './ErdDiagram.jsx'
import { tablesText } from '../lib/usage.js'
import { SequenceDiagram } from './flows/SequenceDiagram.jsx'

const Paras = ({ text }) => {
  const ls = lines(text)
  return ls.length ? ls.map((l, i) => <p key={i}>{l}</p>) : <p className="muted">—</p>
}

/** A RFC montada a partir das abas. Usada no Documento e na página pública (só leitura). */
export function RfcPaper({ name, content: c }) {
  const r = c.rfc
  const rels = relations(c.schema)
  const keys = c.schema.tables.flatMap((t) => (t.keys || []).map((k) => ({ id: k.id, kind: k.kind, table: t.name, name: keyName(t, k), cols: k.cols.map((x) => (findCol(t, x.c)?.name || '?') + (x.desc ? ' DESC' : '')).join(', ') })))
  const rules = c.schema.tables.flatMap((t) => [
    ...t.cols.filter((col) => col.values?.length).map((col) => ({ id: col.id, text: <><code>{t.name}.{col.name}</code> só aceita {col.values.map((v, i) => <span key={v}>{i ? ', ' : ''}<code>{v}</code></span>)}</> })),
    ...(t.checks || []).map((k) => ({ id: k.id, text: <>Em <code>{t.name}</code>: <code>{k.expr}</code> <span className="muted">({checkName(t, k)})</span></> })),
  ])
  return (
    <article className="paper">
      <h1>RFC — {name}</h1>
      <dl className="meta">
        {[['Time', r.team], ['Data', fmtDate(r.date)], ['Versão', r.version], ['Status', r.status], ...(r.stack ? [['Stack', r.stack]] : [])].map(([a, b]) => (
          <div key={a}><dt>{a}</dt><dd>{b || '—'}</dd></div>
        ))}
      </dl>

      <h2>Contextualização</h2>
      <h3>Entendendo o problema</h3>
      <Paras text={r.problem} />
      {r.guarantees.length > 0 && (
        <>
          <p>O serviço precisa sustentar {r.guarantees.length === 1 ? 'uma garantia' : `${r.guarantees.length} garantias`}:</p>
          <ul>
            {r.guarantees.map((g) => (
              <li key={g.id}><b>{g.title || 'Garantia'}:</b> {g.desc}{g.fail && <span className="muted"> Se falhar, {g.fail}</span>}</li>
            ))}
          </ul>
        </>
      )}
      {lines(r.outScope).length > 0 && (
        <>
          <p><b>Fora do escopo desta entrega:</b></p>
          <ul>{lines(r.outScope).map((l, i) => <li key={i}>{l}</li>)}</ul>
        </>
      )}
      <h3>Explicando a solução de forma macro</h3>
      <Paras text={r.solution} />
      {r.alternatives.length > 0 && (
        <>
          <p><b>Alternativas descartadas:</b></p>
          <ul>{r.alternatives.map((a) => <li key={a.id}><b>{a.alt}:</b> {a.why}</li>)}</ul>
        </>
      )}

      <h2>Implementação</h2>
      <h3>Rotas</h3>
      {c.endpoints.length ? (
        <div className="scroll">
          <table className="rt">
            <thead><tr><th>Método</th><th>Caminho</th><th>O que faz</th><th>Entrada</th><th>Saídas (status e quando)</th></tr></thead>
            <tbody>
              {c.endpoints.map((e) => (
                <tr key={e.id}>
                  <td className="np"><span className={'m m-' + e.method}>{e.method}</span></td>
                  <td className="np"><code>{e.path}</code></td>
                  <td>{e.does}{e.auth === 'open' && <><br /><span className="muted">Aberta, sem token</span></>}{tablesText(c, e) && <><br /><span className="muted">{tablesText(c, e)}</span></>}</td>
                  <td>{e.input || '—'}</td>
                  <td>
                    {e.outs.length ? e.outs.map((o, i) => {
                      const x = errorById(c, o.err)
                      return (
                        <span key={o.id} className="outline">
                          {i > 0 && '; '}
                          <span className={statusClass(o.status)}>{o.status}</span>
                          {x && <> <code>{x.code}</code></>} {o.when}
                        </span>
                      )
                    }) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="muted">Nenhuma rota definida.</p>}
      {c.authNote.trim() && <Paras text={c.authNote} />}

      <h3>Banco de dados</h3>
      {c.schema.tables.length ? (
        <>
          <ErdDiagram schema={c.schema} />
          {rels.length > 0 && (
            <>
              <h4>Relacionamentos</h4>
              <div className="scroll">
                <table className="rels">
                  <thead><tr><th>Relação</th><th>Chave estrangeira</th><th>Tipo</th><th>Ao apagar o registro pai</th></tr></thead>
                  <tbody>
                    {rels.map((x) => (
                      <tr key={x.key}>
                        <td>{relationSentence(x)}</td>
                        <td><code>{fkText(x)}</code></td>
                        <td>{x.one ? '1:1' : '1:N'}{x.cols.length > 1 ? ` · ${x.cols.length} colunas` : ''}</td>
                        <td>{DELETE_TEXT[x.c.del] || x.c.del}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {rules.length > 0 && (
            <>
              <h4>Regras dos dados (CHECK)</h4>
              <ul>{rules.map((r) => <li key={r.id}>{r.text}</li>)}</ul>
            </>
          )}
          {keys.length > 0 && (
            <>
              <h4>Chaves e índices</h4>
              <ul>{keys.map((k) => <li key={k.id}>{k.kind === 'uq' ? 'UNIQUE' : 'Índice'} <code>{k.name}</code> em {k.table} ({k.cols})</li>)}</ul>
            </>
          )}
        </>
      ) : <p className="muted">Nenhuma tabela modelada.</p>}

      <h3>Fluxos</h3>
      {c.flows.length ? c.flows.map((f) => (
        <section key={f.id}>
          <h4>{f.name || 'Fluxo'} <span className={'kind k-' + f.kind}>{KIND[f.kind]}</span></h4>
          <div className="seqbox"><SequenceDiagram flow={f} /></div>
          {lines(f.expl).length > 0 && <ol>{lines(f.expl).map((l, i) => <li key={i}>{stripNumber(l)}</li>)}</ol>}
        </section>
      )) : <p className="muted">Nenhum fluxo desenhado.</p>}

      <h3>Catálogo de erros</h3>
      {c.errors.length ? (
        <div className="scroll">
          <table className="rt">
            <thead><tr><th>Código</th><th>HTTP</th><th>Mensagem</th><th>Quando</th></tr></thead>
            <tbody>
              {[...c.errors].sort(byCode).map((x) => (
                <tr key={x.id}><td className="np"><code>{x.code}</code></td><td><span className={statusClass(x.http)}>{x.http}</span></td><td>{x.title}</td><td>{x.when}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="muted">Nenhum erro catalogado.</p>}
      {c.errFormat.trim() && (
        <>
          <p><b>Formato da resposta de erro:</b></p>
          <pre>{c.errFormat}</pre>
        </>
      )}

      <h2>Principal desafio</h2>
      <p><b>Qual é:</b> {r.challenge.what || '—'}</p>
      <p><b>Por que é difícil:</b> {r.challenge.why || '—'}</p>
      <p><b>Como o desenho resolve:</b> {r.challenge.how || '—'}</p>
    </article>
  )
}

/** PDF pelo diálogo de impressão do navegador: texto selecionável e diagramas nítidos. */
export function printRfc(name) {
  const title = document.title
  document.title = `RFC - ${name}`
  const restore = () => { document.title = title; window.removeEventListener('afterprint', restore) }
  window.addEventListener('afterprint', restore)
  setTimeout(() => window.print(), 50)
}
