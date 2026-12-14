import { useId } from 'react'
import { layoutSequence } from '../../lib/sequence.js'

/** Desenha o diagrama de sequência a partir de layoutSequence (lib/sequence.js). */
export function SequenceDiagram({ flow }) {
  const markerId = 'ah' + useId().replace(/[^\w]/g, '')
  const L = layoutSequence(flow)
  if (!L) return <p className="hint2">Adicione participantes.</p>
  return (
    <svg className="seq" width={L.W} height={L.H} viewBox={`0 0 ${L.W} ${L.H}`} role="img" aria-label={`Diagrama de sequência: ${flow.name}`}>
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path className="sq-a" d="M0 0L10 5L0 10z" />
        </marker>
      </defs>
      {L.frames.map((f) => (
        <g key={f.id}>
          <rect className="sq-f" x={f.x} y={f.y} width={f.w} height={f.h} rx="4" />
          <path className="sq-fl" d={`M${f.x} ${f.y + 4}a4 4 0 0 1 4-4h${f.lw - 4}v14l-8 6h-${f.lw - 8}z`} />
          <text className="sq-ft" x={f.x + 7} y={f.y + 14}>{f.label}</text>
        </g>
      ))}
      {L.heads.map((h) => (
        <g key={h.id}>
          <line className="sq-ll" x1={h.x} y1="46" x2={h.x} y2={L.H - 8} />
          <rect className="sq-h" x={h.x - 78} y="10" width="156" height="34" rx="8" />
          <text className="sq-ht" x={h.x} y="32" textAnchor="middle">{h.label}</text>
        </g>
      ))}
      {L.seps.map((s) => (
        <g key={s.id}>
          <line className="sq-sep" x1={s.x1} y1={s.y} x2={s.x2} y2={s.y} />
          <text className="sq-fc" x={s.x1 + 8} y={s.y + 15}>[{s.label}]</text>
        </g>
      ))}
      {L.items.map((it) => {
        if (it.type === 'arrow')
          return (
            <g key={it.id}>
              <text className="sq-t" x={it.lx} y={it.y - 8} textAnchor="middle"><title>{it.full}</title>{it.label}</text>
              <line className={'sq-l' + (it.dashed ? ' r' : '')} x1={it.x1} y1={it.y} x2={it.x2} y2={it.y} strokeDasharray={it.dashed ? '5 4' : undefined} markerEnd={`url(#${markerId})`} />
            </g>
          )
        if (it.type === 'self')
          return (
            <g key={it.id}>
              <path className="sq-l" d={`M${it.x} ${it.y}h34v20h-32`} markerEnd={`url(#${markerId})`} />
              <text className="sq-t" x={it.x + 42} y={it.y + 14}><title>{it.full}</title>{it.label}</text>
            </g>
          )
        return (
          <g key={it.id}>
            <rect className="sq-n" x={it.x} y={it.y} width={it.w} height="28" rx="5" />
            <text className="sq-t" x={it.x + it.w / 2} y={it.y + 18} textAnchor="middle"><title>{it.full}</title>{it.label}</text>
          </g>
        )
      })}
    </svg>
  )
}
