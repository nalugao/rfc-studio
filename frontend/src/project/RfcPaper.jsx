import { fmtDate, lines } from '../lib/ids.js'
import { KIND } from '../lib/model.js'
import { errorById, statusClass } from '../lib/errors.js'
import { relations } from '../lib/schema.js'
import { byCode, relationText, stripNumber } from '../lib/markdown.js'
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
          <div className="erd">
            {c.schema.tables.map((t) => (
              <div className="erc" key={t.id}>
                <b>{t.name}</b>
                <ul>
                  {t.cols.map((col) => (
                    <li key={col.id}>
                      <span className="k">{col.pk && <i className="pk">PK</i>}{col.ref && <i className="fk">FK</i>}{!col.pk && col.uq && <i className="fk">UK</i>}</span>
                      <code>{col.name}</code>
                      <em>{col.type}</em>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {rels.length > 0 && (
            <>
              <p><b>Relacionamentos:</b></p>
              <ul>{rels.map((x) => <li key={x.c.id}>{relationText(x)}</li>)}</ul>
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
