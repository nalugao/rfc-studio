import { useState } from 'react'
import { Modal } from '../../components/Modal.jsx'
import { DELETE_RULES } from '../../lib/model.js'
import { fkType, planRelation } from '../../lib/schema.js'

const DEL_TEXT = {
  'NO ACTION': 'Impede apagar o registro pai enquanto houver registros ligados (padrão).',
  RESTRICT: 'Como NO ACTION, mas verificado imediatamente.',
  CASCADE: 'Apagar o registro pai apaga também os registros ligados.',
  'SET NULL': 'A FK vira NULL quando o pai é apagado (só se não for obrigatória).',
}

function Notation({ l, r }) {
  const W = 120, y = 11
  const end = (x, d, k) => (k === 'many' ? `M${x + d * 13} ${y}L${x} ${y - 7}M${x + d * 13} ${y}L${x} ${y + 7}` : `M${x + d * 6} ${y - 7}V${y + 7}M${x + d * 11} ${y - 7}V${y + 7}`)
  return (
    <svg viewBox={`0 0 ${W} 22`} aria-hidden="true">
      <path d={`M4 ${y}H${W - 4}${end(4, 1, l)}${end(W - 4, -1, r)}`} fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

/** Janela para criar ou editar um relacionamento: tipo (1:1, 1:N, N:1, N:N), obrigatoriedade e ON DELETE. */
export function RelationDialog({ schema, initial, onApply, onRemove, onClose }) {
  const [dlg, setDlg] = useState(initial)
  const set = (patch) => setDlg((d) => ({ ...d, ...patch }))
  const p = planRelation(schema, dlg)
  const isEdit = dlg.mode === 'edit'
  const A = isEdit ? p.parent : schema.tables.find((t) => t.id === dlg.a)
  const B = isEdit ? p.child : schema.tables.find((t) => t.id === dlg.b)
  const an = A?.name || 'A'
  const bn = B?.name || 'B'
  const pn = p.parent?.name || an
  const cn = p.child?.name || bn

  const types = isEdit
    ? [['1N', '1 : N', 'Um para muitos', 'one', 'many', `${an} 1 → N ${bn}`, `FK em ${bn}`], ['11', '1 : 1', 'Um para um', 'one', 'one', `${an} 1 → 1 ${bn}`, `FK única em ${bn}`]]
    : [
        ['1N', '1 : N', 'Um para muitos', 'one', 'many', `${an} 1 → N ${bn}`, `FK em ${bn}`],
        ['N1', 'N : 1', 'Muitos para um', 'many', 'one', `${an} N → 1 ${bn}`, `FK em ${an}`],
        ['11', '1 : 1', 'Um para um', 'one', 'one', `${an} 1 → 1 ${bn}`, `FK única em ${bn}`],
        ['NN', 'N : N', 'Muitos para muitos', 'many', 'many', `${an} N ↔ N ${bn}`, 'cria tabela intermediária'],
      ]

  let preview = ''
  if (!p.err) {
    preview =
      dlg.type === 'NN'
        ? `CREATE TABLE ${p.jn}\n  ${p.na} ${fkType(p.pa)} → ${an}.${p.pa.name}\n  ${p.nb} ${fkType(p.pb)} → ${bn}.${p.pb.name}\n  PRIMARY KEY (${p.na}, ${p.nb})`
        : `${cn}.${p.name} ${fkType(p.pc)}${dlg.req ? ' NOT NULL' : ''}${dlg.type === '11' ? ' UNIQUE' : ''}\n  → ${pn}.${p.pc.name}${isEdit ? '' : p.cc ? '   (usa a coluna existente)' : '   (nova coluna)'}`
  }

  return (
    <Modal title={isEdit ? 'Editar relacionamento' : 'Novo relacionamento'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!p.err) onApply(dlg) }}>
        {isEdit ? (
          <p className="desc">{cn}.<b>{p.name}</b> → {pn}.<b>{p.pc.name}</b></p>
        ) : (
          <div className="pair">
            <label className="fld"><span>Tabela A</span>
              <select value={dlg.a} onChange={(e) => set({ a: e.target.value, parentColId: null, childColId: null })}>
                {schema.tables.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <button type="button" className="ic" title="Inverter A e B" aria-label="Inverter A e B" onClick={() => set({ a: dlg.b, b: dlg.a, parentColId: null, childColId: null })}>⇄</button>
            <label className="fld"><span>Tabela B</span>
              <select value={dlg.b} onChange={(e) => set({ b: e.target.value, parentColId: null, childColId: null })}>
                {schema.tables.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          </div>
        )}

        <h4>Tipo de relacionamento</h4>
        <div className="types" role="radiogroup">
          {types.map(([v, big, title, l, r, ex, fk]) => (
            <label className="opt" key={v}>
              <input type="radio" name="rt" value={v} checked={dlg.type === v} onChange={() => set({ type: v })} />
              <b>{big}</b>
              <span className="t">{title}</span>
              <Notation l={l} r={r} />
              <small>{ex}</small>
              <small>{fk}</small>
            </label>
          ))}
        </div>

        {dlg.type === 'NN' ? (
          <p className="desc">No banco, N:N vira uma tabela intermediária com uma FK para cada lado e chave primária composta. Apagar um registro de qualquer lado apaga suas ligações (ON DELETE CASCADE).</p>
        ) : (
          <>
            <h4>Regras</h4>
            <label className="chk">
              <input type="checkbox" checked={dlg.req} onChange={(e) => set({ req: e.target.checked, del: e.target.checked && dlg.del === 'SET NULL' ? 'NO ACTION' : dlg.del })} />
              Obrigatório
            </label>
            <p className="desc">{dlg.req ? `Todo registro de ${cn} precisa estar ligado a um de ${pn} (NOT NULL).` : `Um registro de ${cn} pode existir sem ${pn} (aceita NULL).`}</p>
            <label className="fld mt"><span>Ao apagar um registro de {pn}</span>
              <select value={dlg.del} onChange={(e) => set({ del: e.target.value })}>
                {DELETE_RULES.map((o) => <option key={o} value={o} disabled={o === 'SET NULL' && dlg.req}>ON DELETE {o}</option>)}
              </select>
            </label>
            <p className="desc">{DEL_TEXT[dlg.del]}</p>
          </>
        )}

        {p.err ? <p className="err">{p.err}</p> : <div className="prev">{preview}</div>}
        <div className="mrow">
          {isEdit && <button type="button" className="btn danger-t left" onClick={onRemove}>Remover relação</button>}
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn pri" disabled={!!p.err}>{isEdit ? 'Salvar' : 'Criar relação'}</button>
        </div>
      </form>
    </Modal>
  )
}
