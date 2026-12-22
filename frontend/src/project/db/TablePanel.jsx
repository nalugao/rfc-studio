import { TABLE_MAX_W, TABLE_MIN_W, TABLE_W, clearRefs, dropRelation, duplicateTable, findTable, fitWidth, makeRoom, newColumn, pruneKeys, relations, tableWidth } from '../../lib/schema.js'
import { KeysSection } from './KeysSection.jsx'
import { ChecksSection, ValuesInput } from './ChecksSection.jsx'
import { OPS, opOf, pruneTableRefs } from '../../lib/usage.js'
import { nid } from '../../lib/ids.js'
import { byId, moveUp, removeById } from '../listOps.js'

/** Painel lateral da tabela selecionada: nome, relacionamentos e colunas com todas as opções. */
export function TablePanel({ schema, endpoints = [], goTab, sel, edit, onSelect, onOpenRelation, onGoto, toast, undoAction }) {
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
  const rels = relations(schema)
  const outs = rels.filter((x) => x.t.id === t.id)
  const ins = rels.filter((x) => x.r.id === t.id && x.t.id !== t.id)
  const names = (cols) => (cols.length === 1 ? cols[0].name : `(${cols.map((x) => x.name).join(', ')})`)
  const editRel = (x) => onOpenRelation({ mode: 'edit', tid: x.t.id, cid: x.c.id, type: x.one ? '11' : '1N', req: x.required, del: x.c.del })

  function toggleFlag(cid, flag, value) {
    upd((tb) => {
      const col = byId(tb.cols, cid)
      col[flag] = value
      if ((flag === 'pk' || flag === 'ai') && value) col.nn = true
    })
  }

  function removeColumn(cid) {
    edit((c) => {
      const tb = findTable(c.schema, t.id)
      dropRelation(tb, cid)
      removeById(tb.cols, cid)
      clearRefs(c.schema, (r) => r.c === cid)
      pruneKeys(c.schema)
    })
    toast('Coluna removida', undoAction)
  }

  function duplicate() {
    let copy = null
    edit((c) => (copy = duplicateTable(c.schema, t.id)))
    if (copy) {
      onSelect(copy.id)
      toast(`Tabela ${copy.name} criada`, undoAction)
    }
  }

  function removeTable() {
    edit((c) => {
      removeById(c.schema.tables, t.id)
      clearRefs(c.schema, (r) => r.t === t.id)
      pruneTableRefs(c)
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

      <div className="fld">
        <span id={'w-' + t.id}>Largura no canvas</span>
        <div className="row wctl">
          <input type="range" min={TABLE_MIN_W} max={TABLE_MAX_W} step="10" value={tableWidth(t)} aria-labelledby={'w-' + t.id} aria-valuetext={`${tableWidth(t)} pixels`} onChange={(e) => { const w = Number(e.target.value); edit((c) => { findTable(c.schema, t.id).w = w; makeRoom(c.schema, t.id) }, 'w.' + t.id) }} />
          <span className="small wval">{tableWidth(t)} px</span>
          <button className="btn sm" onClick={() => edit((c) => { const tb = findTable(c.schema, t.id); tb.w = fitWidth(tb); makeRoom(c.schema, t.id) })}>Ajustar ao conteúdo</button>
          {t.w && t.w !== TABLE_W && <button className="lnk" onClick={() => upd((tb) => delete tb.w)}>Padrão</button>}
        </div>
      </div>

      <div className="rel">
        <h3>Relacionamentos</h3>
        {t.jn && <p className="small">Tabela intermediária de um relacionamento N:N.</p>}
        {outs.length > 0 && (
          <>
            <p className="small">Esta tabela aponta para:</p>
            <ul>
              {outs.map((x) => (
                <li key={x.key}>
                  <span className="badge">{x.one ? '1:1' : 'N:1'}</span>
                  <span><code>{names(x.cols)}</code> → <button className="lnk" onClick={() => onGoto(x.r.id)}>{x.r.name}</button>.<code>{names(x.rcs)}</code></span>
                  <button className="ic" onClick={() => editRel(x)} aria-label="Editar relação">✎</button>
                  <button className="ic" onClick={() => { upd((tb) => dropRelation(tb, x.c.id)); toast(x.cols.length > 1 ? 'Relação removida (as colunas foram mantidas)' : 'Relação removida (a coluna foi mantida)', undoAction) }} aria-label="Remover relação">×</button>
                </li>
              ))}
            </ul>
          </>
        )}
        {ins.length > 0 && (
          <>
            <p className="small">Apontam para esta tabela:</p>
            <ul>
              {ins.map((x) => (
                <li key={x.key}>
                  <span className="badge">{x.one ? '1:1' : '1:N'}</span>
                  <span><button className="lnk" onClick={() => onGoto(x.t.id)}>{x.t.name}</button>.<code>{names(x.cols)}</code> → esta tabela</span>
                  <button className="ic" onClick={() => editRel(x)} aria-label="Editar relação">✎</button>
                </li>
              ))}
            </ul>
          </>
        )}
        {!outs.length && !ins.length && <p className="small">Nenhum relacionamento ainda.</p>}
        <button className="btn pri sm" onClick={() => onOpenRelation({ b: t.id })}>+ Nova relação</button>
      </div>

      <div className="rel">
        <h3>Usada por</h3>
        {endpoints.some((e) => opOf(e, t.id)) ? (
          <ul>
            {endpoints.filter((e) => opOf(e, t.id)).map((e) => (
              <li key={e.id}>
                <span className="badge">{OPS[opOf(e, t.id)]}</span>
                <button className="lnk" onClick={() => goTab?.('endpoints')}><code>{e.method} {e.path}</code></button>
              </li>
            ))}
          </ul>
        ) : <p className="small">Nenhuma rota ligada a esta tabela. Ligue na aba Endpoints, em cada rota.</p>}
      </div>

      <KeysSection key={t.id} t={t} upd={upd} toast={toast} undoAction={undoAction} />
      <ChecksSection key={'ck' + t.id} t={t} upd={upd} toast={toast} undoAction={undoAction} />

      <h3>Colunas</h3>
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
          <div className="r4">
            <ValuesInput values={c.values || []} onChange={(v) => setCol(c.id, 'values', v)} />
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
