import { useEffect, useRef, useState } from 'react'
import { DIALECTS, TYPES, autoLayout, genMermaid, genSQL, applyRelation, clearRefs, dropRelation, duplicateTable, findTable, fixRelation, newColumn, parseSQL, relationIssue, relations } from '../../lib/schema.js'
import { nid } from '../../lib/ids.js'
import { copyText } from '../../components/fields.jsx'
import { Canvas } from './Canvas.jsx'
import { TablePanel } from './TablePanel.jsx'
import { RelationDialog } from './RelationDialog.jsx'
import { CodePane } from './CodePane.jsx'
import { pruneTableRefs } from '../../lib/usage.js'

const zoomKey = (id) => `rfcstudio:zoom:${id}`
const KW = /\b(CREATE|TABLE|PRIMARY|KEY|FOREIGN|REFERENCES|NOT|NULL|UNIQUE|DEFAULT|CONSTRAINT|ALTER|ADD|ON|DELETE|CASCADE|SET|INDEX|GENERATED|BY|AS|IDENTITY|AUTO_INCREMENT|AUTOINCREMENT|ENGINE|CHARSET|RESTRICT|NO|ACTION)\b/

/** Destaque simples de SQL, montado como elementos React (sem HTML cru). */
function SqlHighlight({ sql }) {
  return sql.split('\n').map((line, i) => (
    <span key={i}>
      {line.startsWith('--') ? <span className="cmt">{line}</span> : line.split(KW).map((part, j) => (j % 2 ? <span key={j} className="kw">{part}</span> : part))}
      {'\n'}
    </span>
  ))
}

const ASIDE_KEY = 'rfcstudio:db-aside-w'
const ASIDE_DEFAULT = 400
const ASIDE_MIN = 300
const ASIDE_MAX = 900

export function DatabaseTab({ project, content, edit, toast, undoAction, goTab }) {
  /* largura do painel da direita: arrastável, salva neste navegador */
  const gridRef = useRef(null)
  const [asideW, setAsideWState] = useState(() => {
    const v = Number(localStorage.getItem(ASIDE_KEY))
    return v >= ASIDE_MIN && v <= ASIDE_MAX ? v : ASIDE_DEFAULT
  })
  const setAsideW = (w) => {
    const v = Math.round(Math.min(ASIDE_MAX, Math.max(ASIDE_MIN, w)))
    setAsideWState(v)
    try { localStorage.setItem(ASIDE_KEY, String(v)) } catch { /* sem storage: só nesta visita */ }
  }
  const asideDrag = useRef(false)
  const startAside = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    asideDrag.current = true
    document.body.classList.add('resizing')
  }
  const moveAside = (e) => {
    if (!asideDrag.current || !gridRef.current) return
    const r = gridRef.current.getBoundingClientRect()
    // deixa pelo menos 320px para o canvas
    setAsideW(Math.min(r.right - e.clientX, r.width - 320))
  }
  const endAside = () => {
    asideDrag.current = false
    document.body.classList.remove('resizing')
  }

  const schema = content.schema
  const [sel, setSel] = useState(null)
  const [aside, setAside] = useState('tbl')
  const [dlg, setDlg] = useState(null)
  const [sqlInput, setSqlInput] = useState('')
  const [zoom, setZoomState] = useState(() => Number(localStorage.getItem(zoomKey(project.id))) || 1)
  const setZoom = (z) => {
    setZoomState(z)
    localStorage.setItem(zoomKey(project.id), String(z))
  }

  useEffect(() => {
    if (sel && !findTable(schema, sel)) setSel(null)
  }, [schema, sel])

  useEffect(() => {
    const onKey = (e) => {
      if (dlg || e.target.matches?.('input, textarea, select')) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        e.preventDefault()
        edit((c) => {
          c.schema.tables = c.schema.tables.filter((t) => t.id !== sel)
          clearRefs(c.schema, (r) => r.t === sel)
          pruneTableRefs(c)
        })
        setSel(null)
        toast('Tabela excluída', undoAction)
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D') && sel) {
        e.preventDefault()
        duplicate(sel)
      } else if (e.key === 'Escape') setSel(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sel, dlg, edit, toast, undoAction]) // eslint-disable-line react-hooks/exhaustive-deps

  function duplicate(tid) {
    let copy = null
    edit((c) => (copy = duplicateTable(c.schema, tid)))
    if (copy) {
      setSel(copy.id)
      toast(`Tabela ${copy.name} criada`, undoAction)
    }
  }

  function newTable(wrap) {
    let n = 1
    while (schema.tables.some((t) => t.name === 'tabela_' + n)) n++
    const off = (schema.tables.length % 5) * 16
    const t = {
      id: nid('t'),
      name: 'tabela_' + n,
      jn: false,
      x: Math.max(20, Math.round((wrap.scrollLeft + wrap.clientWidth / 2) / zoom - 125 + off)),
      y: Math.round(wrap.scrollTop / zoom + 60 + off),
      cols: [newColumn('id', 'BIGINT', { pk: true, nn: true, ai: true })],
      keys: [],
    }
    edit((c) => c.schema.tables.push(t))
    setSel(t.id)
    setAside('tbl')
  }

  function openRelation(init) {
    if (!schema.tables.length) return toast('Crie uma tabela primeiro')
    if (init?.mode) return setDlg(init)
    const b = findTable(schema, init?.b) || findTable(schema, sel) || schema.tables[schema.tables.length - 1]
    const a = schema.tables.find((t) => t !== b) || b
    setDlg({ mode: 'new', a: a.id, b: b.id, type: '1N', req: true, del: 'NO ACTION' })
  }

  function applyDialog(d) {
    let res = null
    edit((c) => (res = applyRelation(c.schema, d)))
    setDlg(null)
    if (res) {
      setSel(res.selectId)
      setAside('tbl')
      toast(res.message, undoAction)
    }
  }

  function removeDialogRelation() {
    const d = dlg
    setDlg(null)
    edit((c) => { const t = findTable(c.schema, d.tid); if (t) dropRelation(t, d.cid) })
    toast('Relação removida (a coluna foi mantida)', undoAction)
  }

  function importSql() {
    if (!/create\s+(temporary\s+)?table/i.test(sqlInput)) return toast('Nenhum CREATE TABLE encontrado')
    const tables = parseSQL(sqlInput)
    if (!tables.length) return toast('Não consegui ler as tabelas')
    edit((c) => {
      c.schema.tables = tables
      autoLayout(c.schema, 1200)
      pruneTableRefs(c)
    })
    setSel(null)
    toast(`${tables.length} tabela${tables.length === 1 ? '' : 's'} importada${tables.length === 1 ? '' : 's'}`, undoAction)
  }

  const sql = genSQL(schema, project.name)
  const nCols = schema.tables.reduce((a, t) => a + t.cols.length, 0)
  const rels = relations(schema)
  const nRels = rels.length
  const issues = rels.flatMap((rel) => { const i = relationIssue(rel); return i ? [{ ...i, key: rel.key, tid: rel.t.id, cid: rel.c.id }] : [] })
  function fixIssue(x) {
    let msg = null
    edit((c) => (msg = fixRelation(c.schema, x.tid, x.cid)))
    setSel(x.tid)
    if (msg) toast(msg, undoAction)
  }

  return (
    <div className="dbgrid" ref={gridRef} style={{ '--aside-w': asideW + 'px' }}>
      <datalist id="sql-types">{TYPES.map((t) => <option key={t} value={t} />)}</datalist>
      <Canvas
        schema={schema}
        edit={edit}
        sel={sel}
        onSelect={(id) => { setSel(id); if (id) setAside('tbl') }}
        onNewTable={newTable}
        onLayout={(w) => { edit((c) => autoLayout(c.schema, w)); toast('Tabelas organizadas', undoAction) }}
        onOpenRelation={openRelation}
        zoom={zoom}
        setZoom={setZoom}
        issues={issues}
        onFix={fixIssue}
        onDuplicate={duplicate}
      />
      <aside className="sp">
        <div
          className="asplit"
          role="separator"
          aria-orientation="vertical"
          aria-label="Largura do painel lateral"
          aria-valuenow={asideW}
          aria-valuemin={ASIDE_MIN}
          aria-valuemax={ASIDE_MAX}
          tabIndex={0}
          title="Arraste para mudar a largura · duplo clique volta ao padrão"
          onPointerDown={startAside}
          onPointerMove={moveAside}
          onPointerUp={endAside}
          onPointerCancel={endAside}
          onMouseDown={(e) => e.preventDefault()}
          onDoubleClick={() => { window.getSelection()?.removeAllRanges(); setAsideW(ASIDE_DEFAULT) }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 60 : 20
            if (e.key === 'ArrowLeft') { e.preventDefault(); setAsideW(asideW + step) }
            else if (e.key === 'ArrowRight') { e.preventDefault(); setAsideW(asideW - step) }
            else if (e.key === 'Home') { e.preventDefault(); setAsideW(ASIDE_MAX) }
            else if (e.key === 'End') { e.preventDefault(); setAsideW(ASIDE_MIN) }
          }}
        />
        <div className="stabs" role="tablist">
          {[['tbl', 'Tabela'], ['sql', 'SQL'], ['code', 'Código'], ['io', 'Importar']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={aside === k} onClick={() => setAside(k)}>{l}</button>
          ))}
        </div>
        <section className="pane">
          {aside === 'tbl' && <TablePanel schema={schema} endpoints={content.endpoints} goTab={goTab} sel={sel} edit={edit} onSelect={setSel} onOpenRelation={openRelation} onGoto={setSel} toast={toast} undoAction={undoAction} />}
          {aside === 'sql' && (
            <>
              <div className="seg" role="group" aria-label="Dialeto">
                {Object.entries(DIALECTS).map(([k, l]) => (
                  <button key={k} aria-pressed={schema.dialect === k} onClick={() => edit((c) => (c.schema.dialect = k))}>{l}</button>
                ))}
              </div>
              <div className="row between">
                <label className="chk"><input type="checkbox" checked={schema.fkIdx} onChange={(e) => edit((c) => (c.schema.fkIdx = e.target.checked))} />Índices nas FKs</label>
                <button className="btn pri sm" onClick={async () => toast((await copyText(sql)) ? 'SQL copiado' : 'Não consegui copiar')}>Copiar SQL</button>
              </div>
              {schema.dialect === 'my' && schema.tables.some((t) => t.checks?.length || t.cols.some((c) => c.values?.length)) && (
                <p className="small warnline">O MySQL só aplica CHECK a partir da versão 8.0.16; antes disso ele aceita e ignora.</p>
              )}
              <p className="stats">{schema.tables.length} tabela{schema.tables.length === 1 ? '' : 's'} · {nCols} coluna{nCols === 1 ? '' : 's'} · {nRels} relacionamento{nRels === 1 ? '' : 's'}</p>
              <pre><SqlHighlight sql={sql} /></pre>
            </>
          )}
          {aside === 'code' && <CodePane project={project} content={content} toast={toast} goTab={goTab} />}
          {aside === 'io' && (
            <>
              <p className="small">Cole um script com <code>CREATE TABLE</code> (PostgreSQL, MySQL ou SQLite). A importação substitui as tabelas deste projeto — dá para desfazer.</p>
              <textarea className="mono io" value={sqlInput} onChange={(e) => setSqlInput(e.target.value)} spellCheck={false} aria-label="SQL para importar" placeholder={'CREATE TABLE usuarios (\n  id BIGSERIAL PRIMARY KEY,\n  email VARCHAR(255) NOT NULL UNIQUE\n);'} />
              <div className="row mt">
                <button className="btn pri sm" onClick={importSql}>Importar SQL</button>
                <button className="btn sm" onClick={async () => toast((await copyText(genMermaid(schema))) ? 'Mermaid copiado' : 'Não consegui copiar')}>Copiar Mermaid (ER)</button>
              </div>
              <p className="small">O Mermaid funciona direto em README do GitHub, dentro de um bloco <code>```mermaid</code>.</p>
            </>
          )}
        </section>
      </aside>
      {dlg && <RelationDialog schema={schema} initial={dlg} onApply={applyDialog} onRemove={removeDialogRelation} onClose={() => setDlg(null)} />}
    </div>
  )
}
