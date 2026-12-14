import { inGeneralRules, newError, usesOf } from '../lib/errors.js'
import { AutoTextarea, Field, TextInput } from '../components/fields.jsx'
import { byId, removeById } from './listOps.js'

export function ErrorsTab({ content, edit, toast, undoAction, goTab }) {
  const set = (id, key, v) => edit((c) => (byId(c.errors, id)[key] = v), `err.${id}.${key}`)

  function add() {
    edit((c) => c.errors.push(newError(c)))
  }

  function remove(x) {
    edit((c) => {
      removeById(c.errors, x.id)
      c.endpoints.forEach((ep) => ep.outs.forEach((o) => { if (o.err === x.id) o.err = '' }))
    })
    toast(`Erro ${x.code} excluído`, undoAction)
  }

  return (
    <div className="vwrap">
      <div className="vhead">
        <div>
          <h2>Catálogo de erros</h2>
          <p>Todos os retornos de erro da API num lugar só. Os endpoints escolhem daqui, e cada erro mostra onde é usado.</p>
        </div>
        <div className="row">
          <Field label="Prefixo" className="w130"><TextInput className="mono" value={content.errPrefix} onChange={(v) => edit((c) => (c.errPrefix = v), 'errPrefix')} /></Field>
          <button className="btn sm" onClick={() => edit((c) => c.errors.sort((a, b) => a.code.localeCompare(b.code)))}>Ordenar por código</button>
          <button className="btn pri" onClick={add}>+ Erro</button>
        </div>
      </div>

      {content.errors.length ? (
        <div className="card tight">
          <table className="tbl-e">
            <thead>
              <tr><th className="w150">Código</th><th className="w90">HTTP</th><th>Mensagem</th><th>Quando acontece</th><th className="w210">Usado em</th><th className="w44" /></tr>
            </thead>
            <tbody>
              {content.errors.map((x) => {
                const uses = usesOf(content, x.id)
                const general = inGeneralRules(content, x.id)
                return (
                  <tr key={x.id}>
                    <td><TextInput className="mono" value={x.code} onChange={(v) => set(x.id, 'code', v)} aria-label="Código" /></td>
                    <td><TextInput className="mono" value={x.http} onChange={(v) => set(x.id, 'http', v)} inputMode="numeric" placeholder="4xx" aria-label="Status HTTP" /></td>
                    <td className="wide"><TextInput value={x.title} onChange={(v) => set(x.id, 'title', v)} placeholder="Ex.: Horário já reservado" aria-label="Mensagem" /></td>
                    <td className="wide"><TextInput value={x.when} onChange={(v) => set(x.id, 'when', v)} placeholder="Ex.: outra reserva se sobrepõe" aria-label="Quando acontece" /></td>
                    <td className="wide">
                      <div className="used">
                        {general && <span className="tag">regra geral</span>}
                        {uses.map((e) => <button key={e.id} onClick={() => goTab('endpoints')} title="Abrir endpoints">{e.method} {e.path}</button>)}
                        {!uses.length && !general && <span className="tag">sem uso</span>}
                      </div>
                    </td>
                    <td><button className="ic xs" onClick={() => remove(x)} aria-label={`Excluir erro ${x.code}`}>×</button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <h3>Nenhum erro catalogado</h3>
          <p>Comece pelos genéricos (corpo inválido, sem autorização) e depois os de regra de negócio.</p>
          <button className="btn pri" onClick={add}>+ Erro</button>
        </div>
      )}

      <section className="card mt">
        <h3>Formato da resposta de erro</h3>
        <p className="hint2">O corpo que a API devolve em qualquer erro. Vai para o documento.</p>
        <AutoTextarea className="mono" value={content.errFormat} onChange={(v) => edit((c) => (c.errFormat = v), 'errFormat')} minRows={5} aria-label="Formato da resposta de erro" />
      </section>
    </div>
  )
}
