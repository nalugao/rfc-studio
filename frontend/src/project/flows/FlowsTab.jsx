import { useSearchParams } from 'react-router-dom'
import { nid } from '../../lib/ids.js'
import { KIND } from '../../lib/model.js'
import { BLOCK_KINDS, STEP_KINDS, STEP_PLACEHOLDER, newFlow, newStep, seqMermaid } from '../../lib/sequence.js'
import { AutoTextarea, Field, TextInput, copyText } from '../../components/fields.jsx'
import { byId, moveUp, removeById } from '../listOps.js'
import { SequenceDiagram } from './SequenceDiagram.jsx'

const ADD_BUTTONS = [['msg', '+ Chamada'], ['ret', '+ Resposta'], ['self', '+ Interno'], ['note', '+ Nota'], ['opt', '+ Bloco opt'], ['alt', '+ Bloco alt'], ['else', '+ Senão'], ['end', '+ Fim do bloco']]

export function FlowsTab({ content, edit, toast, undoAction }) {
  const [params, setParams] = useSearchParams()
  const flows = content.flows
  const selId = flows.some((f) => f.id === params.get('f')) ? params.get('f') : flows[0]?.id
  const select = (id) => setParams(id ? { f: id } : {}, { replace: true })
  const flow = flows.find((f) => f.id === selId)

  function add() {
    const f = newFlow(null)
    edit((c) => c.flows.push(f))
    select(f.id)
  }

  return (
    <div className="flowgrid">
      <aside className="flist">
        <div className="row between">
          <h2>Fluxos</h2>
          <button className="btn pri sm" onClick={add}>+ Fluxo</button>
        </div>
        <p className="hint2">Diagramas de sequência: quem chama quem, em que ordem — caminho feliz e falhas.</p>
        <ul>
          {flows.map((f) => (
            <li key={f.id}>
              <button className={'fitem' + (f.id === selId ? ' on' : '')} onClick={() => select(f.id)}>
                <span className={'kind k-' + f.kind}>{KIND[f.kind]}</span>
                <span>{f.name || 'Sem nome'}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section className="flow-ed">
        {flow ? (
          <FlowEditor key={flow.id} flow={flow} content={content} edit={edit} toast={toast} undoAction={undoAction} onSelect={select} />
        ) : (
          <div className="empty">
            <h3>Nenhum fluxo ainda</h3>
            <p>Comece pelo caminho feliz da rota principal; depois desenhe as falhas importantes.</p>
            <button className="btn pri" onClick={add}>+ Fluxo</button>
          </div>
        )}
      </section>
    </div>
  )
}

function FlowEditor({ flow: f, content, edit, toast, undoAction, onSelect }) {
  const upd = (fn, key) => edit((c) => fn(byId(c.flows, f.id), c), key)
  const setStep = (sid, key, v) => upd((fl) => (byId(fl.steps, sid)[key] = v), `st.${sid}.${key}`)
  const partOptions = (allowNone) => (
    <>
      {allowNone && <option value="">—</option>}
      {f.parts.map((p) => <option key={p.id} value={p.id}>{p.name || '?'}</option>)}
    </>
  )

  return (
    <>
      <div className="g3">
        <Field label="Nome do fluxo"><TextInput value={f.name} onChange={(v) => upd((fl) => (fl.name = v), 'fname')} placeholder="Ex.: Reservar uma sala — caminho feliz" /></Field>
        <Field label="Tipo">
          <select value={f.kind} onChange={(e) => upd((fl) => (fl.kind = e.target.value))}>
            {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label="Endpoint">
          <select value={f.ep} onChange={(e) => upd((fl) => (fl.ep = e.target.value))}>
            <option value="">— nenhum —</option>
            {content.endpoints.map((e) => <option key={e.id} value={e.id}>{e.method} {e.path}</option>)}
          </select>
        </Field>
      </div>

      <h4 className="sech">Participantes</h4>
      <div className="parts">
        {f.parts.map((p, i) => (
          <span className="part" key={p.id}>
            <TextInput value={p.name} onChange={(v) => upd((fl) => (byId(fl.parts, p.id).name = v), 'p.' + p.id)} aria-label="Participante" />
            <button className="ic xs" disabled={!i} onClick={() => upd((fl) => moveUp(fl.parts, p.id))} aria-label="Mover para a esquerda">←</button>
            <button
              className="ic xs"
              aria-label="Remover participante"
              onClick={() => {
                upd((fl) => {
                  removeById(fl.parts, p.id)
                  fl.steps = fl.steps.filter((s) => BLOCK_KINDS.has(s.k) || (s.f !== p.id && !(s.t === p.id && s.k !== 'note')))
                  fl.steps.forEach((s) => { if (s.t === p.id) s.t = '' })
                })
                toast('Participante removido (e os passos dele)', undoAction)
              }}
            >×</button>
          </span>
        ))}
        <button className="btn sm" onClick={() => upd((fl) => fl.parts.push({ id: nid('q'), name: 'Serviço' }))}>+ Participante</button>
      </div>

      <h4 className="sech">Diagrama</h4>
      <div className="seqbox"><SequenceDiagram flow={f} /></div>

      <h4 className="sech">Passos</h4>
      <div className="steps">
        {f.steps.map((s, i) => {
          const blk = BLOCK_KINDS.has(s.k)
          return (
            <div className={'step' + (blk ? ' blk' : '')} key={s.id}>
              <span className="sn">{i + 1}</span>
              <select className="sel-k" value={s.k} onChange={(e) => setStep(s.id, 'k', e.target.value)} aria-label="Tipo do passo">
                {STEP_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {blk ? (
                <><span /><span /></>
              ) : (
                <>
                  <select value={s.f} onChange={(e) => setStep(s.id, 'f', e.target.value)} aria-label={s.k === 'note' ? 'Sobre' : 'De'}>{partOptions(false)}</select>
                  {s.k === 'self' ? <span /> : <select value={s.t} onChange={(e) => setStep(s.id, 't', e.target.value)} aria-label={s.k === 'note' ? 'Até' : 'Para'}>{partOptions(s.k === 'note')}</select>}
                </>
              )}
              <span className="stx">{s.k !== 'end' && <TextInput value={s.x} onChange={(v) => setStep(s.id, 'x', v)} placeholder={STEP_PLACEHOLDER[s.k] || ''} aria-label="Texto do passo" />}</span>
              <button className="ic" disabled={!i} onClick={() => upd((fl) => moveUp(fl.steps, s.id))} aria-label="Mover passo para cima">↑</button>
              <button className="ic" onClick={() => upd((fl) => removeById(fl.steps, s.id))} aria-label="Remover passo">×</button>
            </div>
          )
        })}
        {!f.steps.length && <p className="hint2">Nenhum passo ainda.</p>}
      </div>
      <div className="addrow">
        {ADD_BUTTONS.map(([k, l]) => (
          <button key={k} className="btn sm" onClick={() => upd((fl) => fl.steps.push(newStep(fl, k)))}>{l}</button>
        ))}
      </div>

      <h4 className="sech">Explicação passo a passo</h4>
      <AutoTextarea value={f.expl} onChange={(v) => upd((fl) => (fl.expl = v), 'expl')} minRows={4} placeholder={'Um passo por linha — vira lista numerada no documento.'} aria-label="Explicação" />

      <div className="row mt">
        <button
          className="btn sm"
          onClick={() => {
            const copy = structuredClone(f)
            const map = {}
            copy.id = nid('f')
            copy.name = f.name + ' (cópia)'
            copy.parts.forEach((p) => { const n = nid('q'); map[p.id] = n; p.id = n })
            copy.steps.forEach((s) => { s.id = nid('s'); s.f = map[s.f] || ''; s.t = map[s.t] || '' })
            edit((c) => c.flows.splice(c.flows.findIndex((x) => x.id === f.id) + 1, 0, copy))
            onSelect(copy.id)
          }}
        >Duplicar fluxo</button>
        <button className="btn sm" onClick={async () => toast((await copyText(seqMermaid(f))) ? 'Mermaid copiado' : 'Não consegui copiar')}>Copiar Mermaid</button>
        <button className="btn sm danger-t" onClick={() => { edit((c) => removeById(c.flows, f.id)); onSelect(null); toast('Fluxo excluído', undoAction) }}>Excluir fluxo</button>
      </div>
    </>
  )
}
