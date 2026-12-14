import { findCol, findTable, is11, newColumn } from '../../lib/schema.js'
import { nid } from '../../lib/ids.js'
import { byId, moveUp, removeById } from '../listOps.js'

/** Painel lateral da tabela selecionada: nome, relacionamentos e colunas com todas as opções. */
export function TablePanel({ schema, sel, edit, onSelect, onOpenRelation, onGoto, toast, undoAction }) {
  const t = findTable(schema, sel)
  if (!t)
    return (
      <div className="small">
        <p>Selecione uma tabela no canvas para editar nome, colunas, chaves e relacionamentos.</p>
        <p>Para relacionar, passe o mouse sobre uma coluna e arraste o <b className="pink">●</b> até a outra tabela — ou use <b>+ Relação</b>.</p>
      </div>
    )

  const upd = (fn, key) => edit((c) => fn(findTable(c.schema, t.id), c), key)
  const setCol = (cid, key, v) => upd((tb) => (byId(tb.cols, cid)[key] = v), `col.${cid}.${key}`)
  const outs = t.cols.filter((c) => c.ref && findCol(findTable(schema, c.ref.t), c.ref.c))
  const ins = schema.tables.flatMap((o) => (o.id === t.id ? [] : o.cols.filter((c) => c.ref && c.ref.t === t.id).map((c) => ({ o, c }))))
  const editRel = (tb, c) => onOpenRelation({ mode: 'edit', tid: tb.id, cid: c.id, type: is11(tb, c) ? '11' : '1N', req: c.nn || c.pk, del: c.del })

  function toggleFlag(cid, flag, value) {
    upd((tb) => {
      const col = byId(tb.cols, cid)
      col[flag] = value
      if ((flag === 'pk' || flag === 'ai') && value) col.nn = true
    })
  }

  function removeColumn(cid) {
    edit((c) => {
      removeById(findTable(c.schema, t.id).cols, cid)
      for (const tb of c.schema.tables) for (const col of tb.cols) if (col.ref && col.ref.c === cid) col.ref = null
    })
    toast('Coluna removida', undoAction)
  }

  function duplicate() {
    const map = {}
    const copy = { ...structuredClone(t), id: nid('t'), name: t.name + '_copia', x: t.x + 30, y: t.y + 30 }
    copy.cols.forEach((c) => { const n = nid('c'); map[c.id] = n; c.id = n })
    copy.cols.forEach((c) => { if (c.ref && c.ref.t === t.id) c.ref = { t: copy.id, c: map[c.ref.c] } })
    edit((c) => c.schema.tables.push(copy))
    onSelect(copy.id)
  }

  function removeTable() {
    edit((c) => {
      removeById(c.schema.tables, t.id)
      for (const tb of c.schema.tables) for (const col of tb.cols) if (col.ref && col.ref.t === t.id) col.ref = null
    })
    onSelect(null)
    toast('Tabela excluída', undoAction)
  }

  return (
    <>
      <label className="fld">
        <span>Nome da tabela</span>
        <input className="tname" value={t.name} onChange={(e) => upd((tb) => (tb.name = e.target.value.trim()), 'tname.' + t.id)} spellCheck={false} />
      </label>

      <div className="rel">
        <h3>Relacionamentos</h3>
        {t.jn && <p className="small">Tabela intermediária de um relacionamento N:N.</p>}
        {outs.length > 0 && (
          <>
            <p className="small">Esta tabela aponta para:</p>
            <ul>
              {outs.map((c) => {
                const r = findTable(schema, c.ref.t)
                return (
                  <li key={c.id}>
                    <span className="badge">{is11(t, c) ? '1:1' : 'N:1'}</span>
                    <span><code>{c.name}</code> → <button className="lnk" onClick={() => onGoto(r.id)}>{r.name}</button>.<code>{findCol(r, c.ref.c).name}</code></span>
                    <button className="ic" onClick={() => editRel(t, c)} aria-label="Editar relação">✎</button>
                    <button className="ic" onClick={() => { setCol(c.id, 'ref', null); toast('Relação removida (a coluna foi mantida)', undoAction) }} aria-label="Remover relação">×</button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
        {ins.length > 0 && (
          <>
            <p className="small">Apontam para esta tabela:</p>
            <ul>
              {ins.map(({ o, c }) => (
                <li key={c.id}>
                  <span className="badge">{is11(o, c) ? '1:1' : '1:N'}</span>
                  <span><button className="lnk" onClick={() => onGoto(o.id)}>{o.name}</button>.<code>{c.name}</code> → esta tabela</span>
                  <button className="ic" onClick={() => editRel(o, c)} aria-label="Editar relação">✎</button>
                </li>
              ))}
            </ul>
          </>
        )}
        {!outs.length && !ins.length && <p className="small">Nenhum relacionamento ainda.</p>}
        <button className="btn pri sm" onClick={() => onOpenRelation({ b: t.id })}>+ Nova relação</button>
      </div>

      {t.cols.map((c, i) => (
        <div className="col" key={c.id}>
          <div className="r1">
            <input value={c.name} onChange={(e) => setCol(c.id, 'name', e.target.value.trim())} aria-label="Nome da coluna" spellCheck={false} />
            <input className="mono" value={c.type} onChange={(e) => setCol(c.id, 'type', e.target.value.trim())} list="sql-types" aria-label="Tipo" spellCheck={false} />
            <button className="ic" disabled={!i} onClick={() => upd((tb) => moveUp(tb.cols, c.id))} aria-label="Mover para cima">↑</button>
            <button className="ic" onClick={() => removeColumn(c.id)} aria-label="Remover coluna">×</button>
          </div>
          <div className="r2">
            {[['pk', 'PK'], ['nn', 'NOT NULL'], ['uq', 'UNIQUE'], ['ai', 'AUTO INC']].map(([f, l]) => (
              <label className="chk" key={f}><input type="checkbox" checked={c[f]} onChange={(e) => toggleFlag(c.id, f, e.target.checked)} />{l}</label>
            ))}
          </div>
          <div className="r3">
            <input value={c.def} onChange={(e) => setCol(c.id, 'def', e.target.value.trim())} placeholder="DEFAULT" aria-label="Valor padrão" spellCheck={false} />
            <input value={c.note} onChange={(e) => setCol(c.id, 'note', e.target.value)} placeholder="Nota (ex.: vem do catálogo)" aria-label="Nota" />
          </div>
        </div>
      ))}
      {!t.cols.length && <p className="small">Sem colunas ainda.</p>}
      <div className="row">
        <button className="btn pri sm" onClick={() => upd((tb) => tb.cols.push(newColumn('nova_coluna', 'VARCHAR(255)')))}>+ Coluna</button>
        <button className="btn sm" onClick={duplicate}>Duplicar</button>
        <button className="btn sm danger-t" onClick={removeTable}>Excluir tabela</button>
      </div>
    </>
  )
}
