import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { HEAD_H, ROW_H, TABLE_MAX_W, TABLE_MIN_W, findCol, fitWidth, makeRoom, tableWidth, findTable, guessRelation, newColumn, pkCols, relationPath, relations, rowY, tableHeight } from '../../lib/schema.js'
import { byId } from '../listOps.js'

/** Botões de cada linha: liga e desliga direto no card. */
const FLAGS = [
  ['pk', 'PK', 'Chave primária'],
  ['nn', 'NN', 'NOT NULL — obrigatório'],
  ['uq', 'UQ', 'UNIQUE — valor único'],
]
const ZSTEPS = [0.25, 0.33, 0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]
const clampZ = (z) => Math.min(2, Math.max(0.25, z))

/** Canvas do banco: tabelas arrastáveis, linhas de relacionamento, zoom e edição direta no card. */
export function Canvas({ schema, edit, sel, onSelect, onNewTable, onLayout, onOpenRelation, zoom, setZoom, issues = [], onFix, onDuplicate }) {
  const wrapRef = useRef(null)
  const boardRef = useRef(null)
  const drag = useRef(null)
  const pendingScroll = useRef(null)
  const [wrapSize, setWrapSize] = useState({ w: 800, h: 600 })
  const [link, setLink] = useState(null)
  const [inline, setInline] = useState(null) // { tid, cid, field }
  const [colDrag, setColDrag] = useState(null) // { tid, cid, from, to }

  useEffect(() => {
    const el = wrapRef.current
    const ro = new ResizeObserver(() => setWrapSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /* ---------- zoom ---------- */
  const zoomTo = (nz, ax, ay) => {
    const el = wrapRef.current
    nz = clampZ(nz)
    if (ax == null) { ax = el.clientWidth / 2; ay = el.clientHeight / 2 }
    const px = (el.scrollLeft + ax) / zoom
    const py = (el.scrollTop + ay) / zoom
    pendingScroll.current = { x: px * nz - ax, y: py * nz - ay }
    setZoom(Math.round(nz * 100) / 100)
  }
  useLayoutEffect(() => {
    if (pendingScroll.current && wrapRef.current) {
      wrapRef.current.scrollLeft = pendingScroll.current.x
      wrapRef.current.scrollTop = pendingScroll.current.y
      pendingScroll.current = null
    }
  }, [zoom])
  useEffect(() => {
    const el = wrapRef.current
    const onWheel = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomTo(zoom * Math.exp(-e.deltaY * 0.0018), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })
  const step = (dir) => {
    const next = dir > 0 ? ZSTEPS.find((z) => z > zoom + 0.001) : [...ZSTEPS].reverse().find((z) => z < zoom - 0.001)
    zoomTo(next ?? (dir > 0 ? 2 : 0.25))
  }
  const fit = () => {
    if (!schema.tables.length) return zoomTo(1)
    const x0 = Math.min(...schema.tables.map((t) => t.x))
    const y0 = Math.min(...schema.tables.map((t) => t.y))
    const x1 = Math.max(...schema.tables.map((t) => t.x + tableWidth(t)))
    const y1 = Math.max(...schema.tables.map((t) => t.y + tableHeight(t)))
    const el = wrapRef.current
    const nz = clampZ(Math.min(1.5, (el.clientWidth - 40) / (x1 - x0 + 40), (el.clientHeight - 40) / (y1 - y0 + 60)))
    pendingScroll.current = { x: Math.max(0, (x0 - 20) * nz), y: Math.max(0, (y0 - 20) * nz) }
    setZoom(Math.round(nz * 100) / 100)
  }

  /* ---------- tamanho do quadro ---------- */
  const maxX = Math.max(0, ...schema.tables.map((t) => t.x + tableWidth(t)))
  const maxY = Math.max(0, ...schema.tables.map((t) => t.y + tableHeight(t)))
  const bw = Math.max(maxX + 400, wrapSize.w / zoom)
  const bh = Math.max(maxY + 300, wrapSize.h / zoom)

  /* ---------- arrastar tabela ---------- */
  const startDrag = (e, t) => {
    if (e.button !== 0) return
    onSelect(t.id)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { id: t.id, sx: e.clientX, sy: e.clientY, ox: t.x, oy: t.y, key: 'drag:' + t.id + ':' + Date.now() }
  }
  const moveDrag = (e) => {
    const d = drag.current
    if (!d) return
    const x = Math.max(0, Math.round(d.ox + (e.clientX - d.sx) / zoom))
    const y = Math.max(0, Math.round(d.oy + (e.clientY - d.sy) / zoom))
    edit((c) => { const t = findTable(c.schema, d.id); t.x = x; t.y = y }, d.key)
  }
  const endDrag = () => (drag.current = null)

  /* ---------- largura da tabela (alça na borda direita) ---------- */
  const resize = useRef(null)
  const startResize = (e, t) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    onSelect(t.id)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    resize.current = { id: t.id, sx: e.clientX, ow: tableWidth(t), key: 'width:' + t.id + ':' + Date.now() }
  }
  const moveResize = (e) => {
    const r = resize.current
    if (!r) return
    const w = Math.min(TABLE_MAX_W, Math.max(TABLE_MIN_W, Math.round(r.ow + (e.clientX - r.sx) / zoom)))
    edit((c) => { findTable(c.schema, r.id).w = w }, r.key)
  }
  const endResize = () => {
    const r = resize.current
    resize.current = null
    if (r) edit((c) => makeRoom(c.schema, r.id), r.key)
  }
  const fitToContent = (t) => edit((c) => { const x = findTable(c.schema, t.id); x.w = fitWidth(x); makeRoom(c.schema, t.id) })

  /* ---------- arrastar para relacionar ---------- */
  const boardPoint = (e) => {
    const r = boardRef.current.getBoundingClientRect()
    return { mx: (e.clientX - r.left) / zoom, my: (e.clientY - r.top) / zoom }
  }
  const targetAt = (e, from) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)
    const card = el?.closest?.('[data-t]')
    if (!card) return null
    const t = findTable(schema, card.dataset.t)
    const row = el.closest('[data-c]')
    const c = row ? findCol(t, row.dataset.c) : null
    if (!t || (t.id === from.tid && (!c || c.id === from.cid))) return null
    return { tid: t.id, cid: c?.id || null }
  }
  const startLink = (e, t, c) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setLink({ tid: t.id, cid: c.id, ...boardPoint(e), over: null })
  }
  const moveLink = (e) => {
    if (!link) return
    const el = wrapRef.current
    const r = el.getBoundingClientRect()
    const EDGE = 24
    if (e.clientX > r.right - EDGE) el.scrollLeft += 10
    else if (e.clientX < r.left + EDGE) el.scrollLeft -= 10
    if (e.clientY > r.bottom - EDGE) el.scrollTop += 10
    else if (e.clientY < r.top + EDGE) el.scrollTop -= 10
    setLink((l) => ({ ...l, ...boardPoint(e), over: targetAt(e, l) }))
  }
  const endLink = (e) => {
    if (!link) return
    const over = targetAt(e, link)
    setLink(null)
    if (!over) return
    const aT = findTable(schema, link.tid)
    const bT = findTable(schema, over.tid)
    onOpenRelation(guessRelation(aT, findCol(aT, link.cid), bT, over.cid ? findCol(bT, over.cid) : null))
  }

  /* ---------- arrastar coluna para mudar a ordem ---------- */
  const startColDrag = (e, t, c) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    onSelect(t.id)
    setInline(null)
    const from = t.cols.findIndex((x) => x.id === c.id)
    setColDrag({ tid: t.id, cid: c.id, from, to: from })
  }
  const moveColDrag = (e) => {
    if (!colDrag) return
    const t = findTable(schema, colDrag.tid)
    // "to" é a fronteira entre linhas (0 = antes da primeira, n = depois da última)
    const to = Math.max(0, Math.min(t.cols.length, Math.round((boardPoint(e).my - t.y - HEAD_H) / ROW_H)))
    if (to !== colDrag.to) setColDrag((d) => ({ ...d, to }))
  }
  const endColDrag = () => {
    const d = colDrag
    setColDrag(null)
    if (!d) return
    const to = d.to > d.from ? d.to - 1 : d.to
    if (to === d.from) return
    edit((c) => {
      const cols = findTable(c.schema, d.tid).cols
      const [moved] = cols.splice(d.from, 1)
      cols.splice(to, 0, moved)
    })
  }

  /* ---------- edição direta no card ---------- */
  const commitInline = (value, then) => {
    const cur = inline
    if (!cur) return
    const v = value.trim()
    const t = findTable(schema, cur.tid)
    const col = findCol(t, cur.cid)
    if (col && v && v !== col[cur.field]) edit((c) => (byId(findTable(c.schema, cur.tid).cols, cur.cid)[cur.field] = v))
    if (then === 'type') setInline({ ...cur, field: 'type' })
    else if (then === 'next' && t) {
      const i = t.cols.findIndex((x) => x.id === cur.cid)
      setInline(t.cols[i + 1] ? { tid: t.id, cid: t.cols[i + 1].id, field: 'name' } : null)
    } else setInline(null)
  }
  const toggleFlag = (tid, cid, flag) => {
    edit((c) => {
      const col = byId(findTable(c.schema, tid).cols, cid)
      if (flag === 'nn' && col.pk) return // PK é sempre NOT NULL
      col[flag] = !col[flag]
      if (flag === 'pk' && col.pk) col.nn = true
    })
  }
  const addColumn = (t) => {
    let n = t.cols.length
    let name
    do name = 'coluna_' + n++
    while (t.cols.some((c) => c.name === name))
    const col = newColumn(name, 'VARCHAR(255)')
    edit((c) => findTable(c.schema, t.id).cols.push(col))
    onSelect(t.id)
    setInline({ tid: t.id, cid: col.id, field: 'name' })
  }

  /* ---------- linhas ---------- */
  const lines = []
  const labels = []
  const rels = relations(schema)
  for (const rel of rels) {
    const { key, t, c, cols, r, one, required } = rel
    const g = relationPath(rel)
    const hot = sel && (t.id === sel || r.id === sel) ? ' hot' : ''
    const { d, mx, my } = g
    const circles = g.circles.map((q, n) => <circle key={'c' + n} className={'lc' + hot} cx={q.cx} cy={q.cy} r="4" />)
    lines.push(<g key={key}><path className={'ln' + hot} d={d} />{circles}</g>)
    const txt = g.label
    const lw = cols.length > 1 ? 50 : 38
    labels.push(
      <g key={'l' + key} className={'lb' + hot} onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); onOpenRelation({ mode: 'edit', tid: t.id, cid: c.id, type: one ? '11' : '1N', req: required, del: c.del }) }}>
        <title>{cols.length > 1 ? `Editar relacionamento (FK de ${cols.length} colunas)` : 'Editar relacionamento'}</title>
        <rect x={mx - lw / 2} y={my - 11} width={lw} height="22" rx="6" />
        <text x={mx} y={my}>{txt}</text>
      </g>,
    )
  }
  /* contornos: PK composta, FK de várias colunas, UNIQUE composto */
  const groupsOf = (t) => {
    const idx = (ids) => ids.map((id) => t.cols.findIndex((c) => c.id === id)).filter((i) => i >= 0).sort((a, b) => a - b)
    const out = []
    const pk = pkCols(t)
    if (pk.length > 1) out.push({ k: 'pk', key: 'pk', rows: idx(pk.map((c) => c.id)), tag: null, title: 'Chave primária composta' })
    for (const rel of rels) if (rel.t === t && rel.cols.length > 1) out.push({ k: 'fk', key: 'fk' + rel.key, rows: idx(rel.cols.map((c) => c.id)), tag: 'FK', title: `FK composta → ${rel.r.name}` })
    for (const k of t.keys || []) if (k.kind === 'uq' && k.cols.length > 1) out.push({ k: 'uq', key: 'uq' + k.id, rows: idx(k.cols.map((x) => x.c)), tag: `UQ ${k.cols.length}`, title: 'UNIQUE composto' })
    const used = []
    return out.flatMap((g) => {
      const runs = []
      for (const i of g.rows) {
        const last = runs[runs.length - 1]
        if (last && last.end === i - 1) last.end = i
        else runs.push({ start: i, end: i })
      }
      return runs.map((run, n) => {
        let tagTop = null
        if (g.tag && n === 0) {
          tagTop = HEAD_H + ((run.start + run.end + 1) / 2) * ROW_H - 9
          while (used.some((y) => Math.abs(y - tagTop) < 18)) tagTop += 20
          used.push(tagTop)
        }
        return { ...g, id: g.key + '-' + n, top: HEAD_H + run.start * ROW_H, height: (run.end - run.start + 1) * ROW_H, tagTop }
      })
    })
  }

  let tmp = null
  if (link) {
    const t = findTable(schema, link.tid)
    const ax = t.x + tableWidth(t)
    const ay = rowY(t, link.cid)
    const k = Math.max(40, Math.abs(link.mx - ax) / 2)
    tmp = <g><path className="ln tmp" d={`M${ax} ${ay}C${ax + k} ${ay} ${link.mx - k} ${link.my} ${link.mx} ${link.my}`} /><circle cx={link.mx} cy={link.my} r="5" className="tmp-dot" /></g>
  }

  return (
    <div className="cv">
      <div className="tool">
        <button className="btn pri sm" onClick={() => onNewTable(wrapRef.current)}>+ Tabela</button>
        <button className="btn sm" onClick={() => onOpenRelation(null)}>+ Relação</button>
        <button className="btn sm" onClick={() => { onLayout(wrapSize.w / zoom); wrapRef.current.scrollTo(0, 0) }}>Organizar</button>
        <div className="zoom" role="group" aria-label="Zoom">
          <button onClick={() => step(-1)} aria-label="Diminuir zoom" title="Diminuir zoom">−</button>
          <button onClick={() => zoomTo(1)} className="zpct" title="Voltar para 100%">{Math.round(zoom * 100)}%</button>
          <button onClick={() => step(1)} aria-label="Aumentar zoom" title="Aumentar zoom">+</button>
          <button onClick={fit} title="Mostrar todas as tabelas">Ajustar</button>
        </div>
      </div>
      {issues.length > 0 && (
        <div className="warnbar" role="status">
          {issues.map((x) => (
            <div className="wi" key={x.key}>
              <span>{x.msg}</span>
              {x.fixable && <button className="btn sm" onClick={() => onFix(x)}>Corrigir</button>}
            </div>
          ))}
        </div>
      )}
      <div className="wrap" ref={wrapRef}>
        <div className="sizer" style={{ width: bw * zoom, height: bh * zoom }}>
          <div
            ref={boardRef}
            className={'board' + (link ? ' linking' : '')}
            style={{ width: bw, height: bh, transform: `scale(${zoom})` }}
            onPointerDown={(e) => { if (e.target === e.currentTarget) { onSelect(null); setInline(null) } }}
          >
            <svg className="links" width={bw} height={bh} aria-hidden="true">{lines}{labels}{tmp}</svg>
            {schema.tables.map((t) => (
              <div
                key={t.id}
                data-t={t.id}
                className={'tbl' + (t.id === sel ? ' on' : '') + (link?.tid === t.id ? ' src' : '') + (link?.over?.tid === t.id ? ' drop' : '')}
                style={{ left: t.x, top: t.y, width: tableWidth(t) }}
              >
                <span
                  className="rsz"
                  title="Arraste para mudar a largura · duplo clique ajusta ao conteúdo"
                  aria-hidden="true"
                  onPointerDown={(e) => startResize(e, t)}
                  onPointerMove={moveResize}
                  onPointerUp={endResize}
                  onPointerCancel={endResize}
                  onDoubleClick={(e) => { e.stopPropagation(); fitToContent(t) }}
                />
                <div className="th" style={{ height: HEAD_H }} onPointerDown={(e) => startDrag(e, t)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
                  <span className="tnm">{t.name || "sem_nome"}</span>
                  {onDuplicate && (
                    <button
                      type="button"
                      className="tdup"
                      title="Duplicar tabela (Ctrl+D)"
                      aria-label={`Duplicar ${t.name}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => { e.stopPropagation(); onDuplicate(t.id) }}
                    >
                      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="5" y="5" width="9" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M11 3.5V3a1.5 1.5 0 0 0-1.5-1.5H3A1.5 1.5 0 0 0 1.5 3v6.5A1.5 1.5 0 0 0 3 11h.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
                    </button>
                  )}
                  <small>{t.jn ? 'N:N' : `${pkCols(t).length > 1 ? 'PK composta · ' : ''}${t.cols.length} col`}</small>
                </div>
                {t.cols.map((c) => {
                  const editing = inline && inline.tid === t.id && inline.cid === c.id ? inline.field : null
                  return (
                    <div
                      key={c.id}
                      data-c={c.id}
                      className={'tr' + (link?.over?.cid === c.id ? ' drop' : '') + (colDrag?.cid === c.id ? ' moving' : '')}
                      style={{ height: ROW_H }}
                      title={c.note || undefined}
                      onPointerDown={() => onSelect(t.id)}
                    >
                      <span
                        className="grip"
                        title="Arraste para mudar a ordem"
                        aria-hidden="true"
                        onPointerDown={(e) => startColDrag(e, t, c)}
                        onPointerMove={moveColDrag}
                        onPointerUp={endColDrag}
                        onPointerCancel={() => setColDrag(null)}
                      >⋮⋮</span>
                      <span className="flags">
                        {FLAGS.map(([f, label, title]) => (
                          <button
                            key={f}
                            type="button"
                            className={`flag f-${f}${c[f] ? ' on' : ''}`}
                            aria-pressed={c[f]}
                            aria-label={`${title} em ${c.name}`}
                            title={f === 'nn' && c.pk ? 'NOT NULL — sempre ligado na chave primária' : title}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => { e.stopPropagation(); onSelect(t.id); toggleFlag(t.id, c.id, f) }}
                          >{label}</button>
                        ))}
                      </span>
                      <span className="namecell">
                        {c.ref && <i className="fk-tag" title="Chave estrangeira">FK</i>}
                        {editing === 'name' ? (
                          <InlineInput value={c.name} label="Nome da coluna" onCommit={commitInline} onCancel={() => setInline(null)} enterThen="type" />
                        ) : (
                          <span className={'cn' + (c.nn || c.pk ? '' : ' nul')} title="Clique para renomear" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); onSelect(t.id); setInline({ tid: t.id, cid: c.id, field: 'name' }) }}>{c.name || '—'}</span>
                        )}
                      </span>
                      {editing === 'type' ? (
                        <InlineInput value={c.type} label="Tipo da coluna" list="sql-types" type onCommit={commitInline} onCancel={() => setInline(null)} />
                      ) : (
                        <span className="ty" title="Clique para mudar o tipo" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); onSelect(t.id); setInline({ tid: t.id, cid: c.id, field: 'type' }) }}>{c.type}</span>
                      )}
                      <span className="hd" title="Arraste até outra tabela para relacionar" onPointerDown={(e) => startLink(e, t, c)} onPointerMove={moveLink} onPointerUp={endLink} onPointerCancel={() => setLink(null)} />
                    </div>
                  )
                })}
                {groupsOf(t).map((g) => (
                  <div key={g.id}>
                    <div className={'grp grp-' + g.k} style={{ top: g.top, height: g.height }} title={g.title} />
                    {g.tagTop != null && <i className={'gtag gtag-' + g.k} style={{ top: g.tagTop }} title={g.title}>{g.tag}</i>}
                  </div>
                ))}
                {colDrag?.tid === t.id && colDrag.to !== colDrag.from && colDrag.to !== colDrag.from + 1 && (
                  <div className="col-drop" style={{ top: HEAD_H + colDrag.to * ROW_H - 2 }} />
                )}
                <button className="addc" title="Adicionar coluna" aria-label={`Adicionar coluna em ${t.name}`} onPointerDown={(e) => e.preventDefault()} onClick={() => addColumn(t)}>+</button>
              </div>
            ))}
            {!schema.tables.length && (
              <div className="empty-board">
                <h3>Nenhuma tabela ainda</h3>
                <p>Crie a primeira tabela ou cole um CREATE TABLE na aba Importar ao lado.</p>
                <button className="btn pri" onClick={() => onNewTable(wrapRef.current)}>+ Tabela</button>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="legend">
        <span><i className="flag f-pk on">PK</i> <i className="flag f-nn on">NN</i> <i className="flag f-uq on">UQ</i> clique para ligar e desligar</span>
        <span>nome? = aceita NULL</span>
        <span><b className="pink">●</b> arraste para relacionar</span>
        <span>clique no nome ou tipo para editar</span>
        <span>⋮⋮ arraste para reordenar</span>
        <span>Ctrl + roda = zoom</span>
      </div>
    </div>
  )
}

function InlineInput({ value, label, list, type, onCommit, onCancel, enterThen }) {
  const done = useRef(false)
  const finish = (v, then) => {
    if (done.current) return
    done.current = true
    onCommit(v, then)
  }
  return (
    <input
      className={'inl' + (type ? ' inl-t' : '')}
      defaultValue={value}
      autoFocus
      list={list}
      spellCheck={false}
      aria-label={label}
      onFocus={(e) => e.target.select()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') { e.preventDefault(); finish(e.currentTarget.value, enterThen || null) }
        else if (e.key === 'Tab') { e.preventDefault(); finish(e.currentTarget.value, enterThen || 'next') }
        else if (e.key === 'Escape') { e.preventDefault(); done.current = true; onCancel() }
      }}
      onBlur={(e) => finish(e.currentTarget.value, null)}
    />
  )
}
