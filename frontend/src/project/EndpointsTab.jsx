import { useState } from 'react'
import { nid } from '../lib/ids.js'
import { METHODS } from '../lib/model.js'
import { newError, statusClass } from '../lib/errors.js'
import { newFlow } from '../lib/sequence.js'
import { AutoTextarea, Field, TextInput, downloadText } from '../components/fields.jsx'
import { genOpenApi } from '../lib/gen/openapi.js'
import { slugify } from '../lib/ids.js'
import { byId, moveUp, removeById } from './listOps.js'
import { OPS, nextOp, opOf } from '../lib/usage.js'

const METHOD_ORDER = { GET: 0, POST: 1, PUT: 2, PATCH: 3, DELETE: 4 }

function setOp(ep, tid, op) {
  ep.tables = ep.tables.filter((x) => x.t !== tid)
  if (op) ep.tables.push({ t: tid, op })
}

export function EndpointsTab({ project, content, edit, toast, undoAction, goTab }) {
  const [open, setOpen] = useState(() => new Set())
  const [filter, setFilter] = useState('')
  const toggle = (id) => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const q = filter.toLowerCase()
  const list = content.endpoints.filter((e) => !q || `${e.method} ${e.path} ${e.does}`.toLowerCase().includes(q))
  const errs = [...content.errors].sort((a, b) => a.code.localeCompare(b.code))

  const setEp = (id, key, v) => edit((c) => (byId(c.endpoints, id)[key] = v), `ep.${id}.${key}`)
  const setOut = (eid, oid, key, v) => edit((c) => (byId(byId(c.endpoints, eid).outs, oid)[key] = v), `out.${oid}.${key}`)

  function chooseError(eid, oid, value) {
    edit((c) => {
      const out = byId(byId(c.endpoints, eid).outs, oid)
      if (value === '__new') {
        const x = newError(c, { http: out.status || '400', when: out.when })
        c.errors.push(x)
        out.err = x.id
        toast(`Erro ${x.code} criado no catálogo — descreva na aba Erros`)
      } else {
        out.err = value
        const x = byId(c.errors, value)
        if (x?.http) out.status = x.http
      }
    })
  }

  function addEndpoint() {
    const ep = { id: nid('e'), method: 'GET', path: '/', does: '', auth: 'token', input: '', tables: [], outs: [{ id: nid('o'), status: '200', err: '', when: '' }] }
    edit((c) => c.endpoints.push(ep))
    setOpen((s) => new Set(s).add(ep.id))
    setFilter('')
  }

  return (
    <div className="vwrap">
      <div className="vhead">
        <div>
          <h2>Endpoints</h2>
          <p>Método, caminho e responsabilidade de cada rota — com a entrada que importa e cada saída possível.</p>
        </div>
        <div className="row">
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrar rotas" aria-label="Filtrar rotas" className="w200" />
          <button className="btn sm" onClick={() => { edit((c) => c.endpoints.sort((a, b) => a.path.localeCompare(b.path) || METHOD_ORDER[a.method] - METHOD_ORDER[b.method])); toast('Rotas ordenadas por caminho', undoAction) }}>Ordenar</button>
          <button className="btn sm" disabled={!content.endpoints.length} title="OpenAPI 3 com rotas, saídas e códigos do catálogo de erros" onClick={() => downloadText(`${slugify(project.name) || 'api'}-openapi.yaml`, genOpenApi(project.name, content), 'application/yaml')}>Baixar OpenAPI</button>
          <button className="btn pri" onClick={addEndpoint}>+ Endpoint</button>
        </div>
      </div>

      <section className="card">
        <h3>Autenticação e regras gerais</h3>
        <p className="hint2">O que vale para todas as rotas (token, cabeçalhos, paginação). Um código de erro citado aqui conta como usado.</p>
        <AutoTextarea value={content.authNote} onChange={(v) => edit((c) => (c.authNote = v), 'authNote')} minRows={2} placeholder="Ex.: Todas as rotas, menos /health, exigem Authorization: Bearer <token>; sem ele, 401." aria-label="Regras gerais" />
      </section>

      {list.map((e) => {
        const isOpen = open.has(e.id)
        const statuses = [...new Set(e.outs.map((o) => o.status).filter(Boolean))].sort()
        const flows = content.flows.filter((f) => f.ep === e.id)
        return (
          <article className={'ep' + (isOpen ? ' open' : '')} key={e.id} id={'ep-' + e.id}>
            <button className="eph" onClick={() => toggle(e.id)} aria-expanded={isOpen}>
              <span className={'m m-' + e.method}>{e.method}</span>
              <span className="path">{e.path || '/'}</span>
              <span className="does">{e.does.split('\n')[0]}</span>
              <span className="chips">
                {e.auth === 'open' && <span className="lock">aberta</span>}
                {statuses.map((s) => <span key={s} className={statusClass(s)}>{s}</span>)}
              </span>
            </button>
            {isOpen && (
              <div className="epb">
                <div className="g3">
                  <Field label="Método">
                    <select value={e.method} onChange={(ev) => setEp(e.id, 'method', ev.target.value)}>
                      {METHODS.map((m) => <option key={m}>{m}</option>)}
                    </select>
                  </Field>
                  <Field label="Caminho"><TextInput className="mono" value={e.path} onChange={(v) => setEp(e.id, 'path', v)} placeholder="/recurso/{key}" /></Field>
                  <Field label="Autenticação">
                    <select value={e.auth} onChange={(ev) => setEp(e.id, 'auth', ev.target.value)}>
                      <option value="token">Exige token</option>
                      <option value="open">Aberta</option>
                    </select>
                  </Field>
                </div>
                <Field label="Responsabilidade — o que faz"><AutoTextarea value={e.does} onChange={(v) => setEp(e.id, 'does', v)} minRows={2} placeholder="Ex.: Reserva uma sala; nunca deixa duas reservas se sobreporem." /></Field>
                <Field label="Entrada — campos que importam"><AutoTextarea value={e.input} onChange={(v) => setEp(e.id, 'input', v)} minRows={2} placeholder="Ex.: room_key, starts_at, ends_at" /></Field>
                <div>
                  <div className="sech">Tabelas — o que a rota lê e grava</div>
                  {content.schema.tables.length ? (
                    <div className="tuse" role="group" aria-label="Tabelas usadas pela rota">
                      {content.schema.tables.map((t) => {
                        const op = opOf(e, t.id)
                        return (
                          <button key={t.id} className={'tchip' + (op ? ' t-' + op : '')} aria-label={`${t.name}: ${op ? OPS[op] : 'não usa'} (clique para mudar)`} title="Clique para alternar: não usa → lê → grava → lê e grava" onClick={() => edit((c) => setOp(byId(c.endpoints, e.id), t.id, nextOp(op)))}>
                            <span>{t.name}</span>{op && <b>{OPS[op]}</b>}
                          </button>
                        )
                      })}
                    </div>
                  ) : <p className="hint2">Modele as tabelas na aba Banco de dados para ligá-las às rotas.</p>}
                </div>
                <div>
                  <div className="sech">Saídas — status e quando</div>
                  <div className="outs">
                    <div className="outh"><span>Status</span><span>Erro do catálogo</span><span>Quando</span><span /></div>
                    {e.outs.map((o) => (
                      <div className="out" key={o.id}>
                        <TextInput className="mono" value={o.status} onChange={(v) => setOut(e.id, o.id, 'status', v)} placeholder="200" inputMode="numeric" aria-label="Status" />
                        <select value={o.err} onChange={(ev) => chooseError(e.id, o.id, ev.target.value)} aria-label="Erro do catálogo">
                          <option value="">— sucesso / sem código —</option>
                          {errs.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.http}{x.title ? ' · ' + x.title : ''}</option>)}
                          <option value="__new">+ Criar novo erro no catálogo…</option>
                        </select>
                        <span className="owhen"><TextInput value={o.when} onChange={(v) => setOut(e.id, o.id, 'when', v)} placeholder="Ex.: horário já reservado" aria-label="Quando" /></span>
                        <button className="ic" onClick={() => edit((c) => removeById(byId(c.endpoints, e.id).outs, o.id))} aria-label="Remover saída">×</button>
                      </div>
                    ))}
                  </div>
                  <div className="addrow"><button className="btn sm" onClick={() => edit((c) => byId(c.endpoints, e.id).outs.push({ id: nid('o'), status: '', err: '', when: '' }))}>+ Saída</button></div>
                </div>
                <div className="row between ep-foot">
                  <div className="row small">
                    {flows.length ? <>Fluxos: {flows.map((f) => <button key={f.id} className="lnk" onClick={() => goTab('fluxos?f=' + f.id)}>{f.name || 'sem nome'}</button>)}</> : 'Nenhum fluxo desenhado para esta rota.'}
                  </div>
                  <div className="row">
                    <button className="btn sm" onClick={() => { const f = newFlow(e); edit((c) => c.flows.push(f)); goTab('fluxos?f=' + f.id) }}>+ Fluxo desta rota</button>
                    <button className="btn sm" onClick={() => edit((c) => moveUp(c.endpoints, e.id))} aria-label="Mover para cima">↑</button>
                    <button className="btn sm" onClick={() => edit((c) => { const i = c.endpoints.findIndex((x) => x.id === e.id); const copy = { ...structuredClone(e), id: nid('e'), outs: e.outs.map((o) => ({ ...o, id: nid('o') })) }; c.endpoints.splice(i + 1, 0, copy); setOpen((s) => new Set(s).add(copy.id)) })}>Duplicar</button>
                    <button className="btn sm danger-t" onClick={() => { edit((c) => { removeById(c.endpoints, e.id); c.flows.forEach((f) => { if (f.ep === e.id) f.ep = '' }) }); toast('Endpoint excluído', undoAction) }}>Excluir</button>
                  </div>
                </div>
              </div>
            )}
          </article>
        )
      })}
      {!list.length && (content.endpoints.length ? <p className="hint2">Nenhuma rota com esse filtro.</p> : (
        <div className="empty">
          <h3>Nenhum endpoint ainda</h3>
          <p>Liste as rotas que o serviço expõe: método, caminho e o que cada uma faz.</p>
          <button className="btn pri" onClick={addEndpoint}>+ Endpoint</button>
        </div>
      ))}
    </div>
  )
}
