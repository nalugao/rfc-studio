import { HEAD_H, ROW_H, relationPath, relations, tableHeight, tableWidth } from '../lib/schema.js'

const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/** Diagrama entidade-relacionamento estático (documento e PDF), com a disposição do canvas. */
export function ErdDiagram({ schema }) {
  const tables = schema.tables
  if (!tables.length) return null
  const rels = relations(schema)
  const pad = 70
  const minX = Math.min(...tables.map((t) => t.x)) - pad
  const minY = Math.min(...tables.map((t) => t.y)) - 30
  const maxX = Math.max(...tables.map((t) => t.x + tableWidth(t))) + pad
  const maxY = Math.max(...tables.map((t) => t.y + tableHeight(t))) + 30
  const w = maxX - minX
  const h = maxY - minY
  const fkIds = new Set(rels.flatMap((r) => r.cols.map((c) => c.id)))

  return (
    <figure className="erdfig">
      <svg className="erdsvg" viewBox={`${minX} ${minY} ${w} ${h}`} style={{ maxWidth: w }} role="img" aria-label={`Diagrama do banco: ${tables.length} tabelas e ${rels.length} relacionamentos`}>
        {rels.map((rel) => {
          const g = relationPath(rel)
          return (
            <g key={rel.key}>
              <path className="eln" d={g.d} />
              {g.circles.map((q, i) => <circle key={i} className="elc" cx={q.cx} cy={q.cy} r="4" />)}
            </g>
          )
        })}
        {tables.map((t) => {
          const W = tableWidth(t)
          const nameMax = Math.floor((W - 64) / 8.6)
          const colMax = Math.max(8, Math.floor((W - 160) / 7.4))
          return (
          <g key={t.id} transform={`translate(${t.x} ${t.y})`}>
            <rect className="ecard" width={W} height={tableHeight(t)} rx="10" />
            <path className="ehead" d={`M0 10a10 10 0 0 1 10-10h${W - 20}a10 10 0 0 1 10 10v${HEAD_H - 10}h-${W}z`} />
            <text className="ename" x="12" y={HEAD_H / 2}>{cut(t.name, nameMax)}</text>
            <text className="ecount" x={W - 12} y={HEAD_H / 2}>{t.jn ? 'N:N' : `${t.cols.length} col`}</text>
            {t.cols.map((c, i) => {
              const y = HEAD_H + i * ROW_H
              const mark = c.pk ? 'PK' : fkIds.has(c.id) ? 'FK' : c.uq ? 'UQ' : ''
              return (
                <g key={c.id}>
                  {i > 0 && <line className="esep" x1="0" x2={W} y1={y} y2={y} />}
                  {mark && <text className={'emark m-' + mark.toLowerCase()} x="12" y={y + ROW_H / 2}>{mark}{c.pk && fkIds.has(c.id) ? '·FK' : ''}</text>}
                  <text className="ecol" x="52" y={y + ROW_H / 2}>{cut(c.name, colMax)}{!(c.nn || c.pk) ? '?' : ''}</text>
                  <text className="etype" x={W - 12} y={y + ROW_H / 2}>{cut(c.type, 14)}</text>
                </g>
              )
            })}
          </g>
          )
        })}
        {rels.map((rel) => {
          const g = relationPath(rel)
          const lw = rel.cols.length > 1 ? 50 : 38
          return (
            <g key={'l' + rel.key} className="elb">
              <rect x={g.mx - lw / 2} y={g.my - 11} width={lw} height="22" rx="6" />
              <text x={g.mx} y={g.my}>{g.label}</text>
            </g>
          )
        })}
      </svg>
      <figcaption>Disposição do canvas. Pé de galinha = “muitos”, traço duplo = obrigatório, círculo = opcional; <i>nome?</i> aceita NULL.</figcaption>
    </figure>
  )
}
