import { useState } from 'react'
import { findCol, keyName, pkCols } from '../../lib/schema.js'
import { nid } from '../../lib/ids.js'

const KIND = { uq: 'UNIQUE', idx: 'INDEX' }

/** Chaves e índices da tabela: PK (vem das colunas), UNIQUE e índices de uma ou mais colunas. */
export function KeysSection({ t, upd, toast, undoAction }) {
  const [draft, setDraft] = useState(null) // { id?, kind, name, cols: [{ c, desc }] }
  const pk = pkCols(t)
  const keys = t.keys || []
  const colName = (id) => findCol(t, id)?.name || '?'

  const startNew = () => setDraft({ kind: 'uq', name: '', cols: [] })
  const startEdit = (k) => setDraft(structuredClone(k))
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }))
  const move = (i, dir) => setDraft((d) => {
    const cols = [...d.cols]
    const j = i + dir
    if (j < 0 || j >= cols.length) return d
    ;[cols[i], cols[j]] = [cols[j], cols[i]]
    return { ...d, cols }
  })

  function save() {
    if (!draft.cols.length) return toast('Escolha pelo menos uma coluna')
    const k = { ...draft, id: draft.id || nid('k'), cols: draft.kind === 'uq' ? draft.cols.map((x) => ({ ...x, desc: false })) : draft.cols }
    upd((tb) => {
      tb.keys = tb.keys || []
      const i = tb.keys.findIndex((x) => x.id === k.id)
      if (i >= 0) tb.keys[i] = k
      else tb.keys.push(k)
    })
    setDraft(null)
  }

  function remove(k) {
    upd((tb) => (tb.keys = (tb.keys || []).filter((x) => x.id !== k.id)))
    if (draft?.id === k.id) setDraft(null)
    toast(`${KIND[k.kind]} removido`, undoAction)
  }

  const free = t.cols.filter((c) => !draft?.cols.some((x) => x.c === c.id))
  const autoName = draft ? keyName(t, { ...draft, name: '' }) : ''

  return (
    <div className="keys">
      <h3>Chaves e índices</h3>
      <div className="klist">
        <div className="krow">
          <span className="kkind kk-pk">PRIMARY</span>
          <div>
            {pk.length ? <div className="kchips">{pk.map((c) => <span className="kchip" key={c.id}>{c.name}</span>)}</div> : <span className="small">Nenhuma</span>}
            <div className="kname">vem dos botões PK das colunas</div>
          </div>
          <span />
        </div>
        {keys.map((k) => (
          <div className="krow" key={k.id}>
            <span className={'kkind kk-' + k.kind}>{KIND[k.kind]}</span>
            <div>
              <div className="kchips">{k.cols.map((x) => <span className="kchip" key={x.c}>{colName(x.c)}{x.desc ? ' DESC' : ''}</span>)}</div>
              <div className="kname">{keyName(t, k)}</div>
            </div>
            <span className="row">
              <button className="ic" onClick={() => startEdit(k)} aria-label={`Editar ${keyName(t, k)}`}>✎</button>
              <button className="ic" onClick={() => remove(k)} aria-label={`Remover ${keyName(t, k)}`}>×</button>
            </span>
          </div>
        ))}
      </div>

      {draft ? (
        <div className="ked">
          <div className="row between">
            <b>{draft.id ? 'Editar chave' : 'Nova chave'}</b>
            <div className="seg" role="group" aria-label="Tipo">
              {Object.entries(KIND).map(([v, l]) => <button key={v} aria-pressed={draft.kind === v} onClick={() => set({ kind: v })}>{l}</button>)}
            </div>
          </div>
          <p className="small">{draft.kind === 'uq' ? 'A combinação dessas colunas não pode se repetir.' : 'Acelera buscas e ordenações por essas colunas, na ordem abaixo.'}</p>
          {draft.cols.map((x, i) => (
            <div className="kc" key={x.c}>
              <span className="n">{i + 1}</span>
              <span>{colName(x.c)}</span>
              {draft.kind === 'idx' ? (
                <button className={'flag' + (x.desc ? ' on' : '')} style={{ opacity: 1 }} aria-pressed={x.desc} onClick={() => set({ cols: draft.cols.map((y, j) => (j === i ? { ...y, desc: !y.desc } : y)) })} title="Ordem decrescente">DESC</button>
              ) : <span />}
              <button className="ic" disabled={!i} onClick={() => move(i, -1)} aria-label={`Subir ${colName(x.c)}`}>↑</button>
              <button className="ic" disabled={i === draft.cols.length - 1} onClick={() => move(i, 1)} aria-label={`Descer ${colName(x.c)}`}>↓</button>
              <button className="ic" onClick={() => set({ cols: draft.cols.filter((_, j) => j !== i) })} aria-label={`Tirar ${colName(x.c)}`}>×</button>
            </div>
          ))}
          {free.length > 0 && (
            <select value="" onChange={(e) => e.target.value && set({ cols: [...draft.cols, { c: e.target.value, desc: false }] })} aria-label="Adicionar coluna">
              <option value="">+ adicionar coluna…</option>
              {free.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <label className="fld">
            <span>Nome (vazio = automático)</span>
            <input className="mono" value={draft.name} placeholder={autoName} onChange={(e) => set({ name: e.target.value.trim() })} spellCheck={false} />
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn sm" onClick={() => setDraft(null)}>Cancelar</button>
            <button className="btn pri sm" onClick={save}>{draft.id ? 'Salvar' : 'Adicionar'}</button>
          </div>
        </div>
      ) : (
        <button className="btn sm mt" onClick={startNew}>+ UNIQUE ou índice</button>
      )}
    </div>
  )
}
