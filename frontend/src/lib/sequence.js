import { nid } from './ids.js'

export const STEP_KINDS = [
  ['msg', 'Chamada →'],
  ['ret', 'Resposta ⇠'],
  ['self', 'Interno ⟲'],
  ['note', 'Nota'],
  ['opt', 'Bloco opt'],
  ['alt', 'Bloco alt'],
  ['loop', 'Bloco loop'],
  ['else', 'Senão (else)'],
  ['end', 'Fim do bloco'],
]
export const BLOCK_KINDS = new Set(['opt', 'alt', 'loop', 'else', 'end'])
export const STEP_PLACEHOLDER = {
  msg: 'Ex.: POST /bookings {room_key, starts_at}',
  ret: 'Ex.: 201 {booking_key}',
  self: 'Ex.: valida o corpo',
  note: 'Ex.: linha da sala travada',
  opt: 'Condição (ex.: veio shelf_key)',
  alt: 'Condição (ex.: já existe)',
  loop: 'Condição',
  else: 'Senão (ex.: outro caso)',
}

const COL_W = 190
const CHAR_W = 6.8
const cut = (s, m) => {
  s = s || ''
  m = Math.max(4, m)
  return s.length > m ? s.slice(0, m - 1) + '…' : s
}

/**
 * Calcula a geometria do diagrama de sequência a partir dos passos.
 * O componente SequenceDiagram só desenha o que vem daqui.
 */
export function layoutSequence(flow) {
  const ps = flow.parts
  if (!ps.length) return null
  const W = ps.length * COL_W + 40
  const X = {}
  ps.forEach((p, i) => (X[p.id] = 20 + COL_W / 2 + i * COL_W))
  let y = 66
  const items = []
  const blocks = []
  const frames = []
  const seps = []
  for (const s of flow.steps) {
    const xf = X[s.f]
    const xt = X[s.t]
    if ((s.k === 'msg' || s.k === 'ret') && xf != null && xt != null && xf !== xt) {
      y += 28
      const dir = xt > xf ? 1 : -1
      items.push({ type: 'arrow', id: s.id, x1: xf, x2: xt - dir * 2, y, dashed: s.k === 'ret', label: cut(s.x, Math.floor(Math.abs(xt - xf) / CHAR_W)), full: s.x, lx: (xf + xt) / 2 })
      y += 10
    } else if ((s.k === 'self' || s.k === 'msg' || s.k === 'ret') && xf != null) {
      y += 16
      items.push({ type: 'self', id: s.id, x: xf, y, label: cut(s.x, Math.floor((COL_W - 50) / CHAR_W)), full: s.x })
      y += 32
    } else if (s.k === 'note') {
      const a = xf ?? X[ps[0].id]
      const b = xt ?? a
      const cx = (a + b) / 2
      const need = Math.max(Math.abs(b - a) + 160, (s.x || '').length * (CHAR_W + 0.1) + 28)
      let l = cx - need / 2
      let r = cx + need / 2
      if (l < 6) { r += 6 - l; l = 6 }
      if (r > W - 6) { l = Math.max(6, l - (r - W + 6)); r = W - 6 }
      y += 12
      items.push({ type: 'note', id: s.id, x: l, w: r - l, y, label: cut(s.x, Math.floor((r - l) / CHAR_W)), full: s.x })
      y += 36
    } else if (s.k === 'opt' || s.k === 'alt' || s.k === 'loop') {
      y += 10
      blocks.push({ k: s.k, x: s.x, y, d: blocks.length, id: s.id })
      y += 26
    } else if (s.k === 'else') {
      y += 8
      const b = blocks[blocks.length - 1]
      seps.push({ id: s.id, y, label: cut(s.x, 50), d: b ? b.d : 0 })
      y += 22
    } else if (s.k === 'end') {
      const b = blocks.pop()
      if (b) { y += 10; frames.push({ ...b, y2: y }) }
      y += 4
    }
  }
  while (blocks.length) { const b = blocks.pop(); y += 10; frames.push({ ...b, y2: y }) }
  const H = y + 28
  return {
    W, H,
    heads: ps.map((p) => ({ id: p.id, x: X[p.id], label: cut(p.name, 22) })),
    frames: frames.map((b) => {
      const x = 8 + b.d * 8
      const label = b.k + (b.x ? ' [' + cut(b.x, 40) + ']' : '')
      return { id: b.id, x, y: b.y, w: W - 16 - b.d * 16, h: b.y2 - b.y, label, lw: Math.min(W - 26, label.length * 6.6 + 16) }
    }),
    seps: seps.map((s) => ({ ...s, x1: 8 + s.d * 8, x2: W - 8 - s.d * 8 })),
    items,
  }
}

export function seqMermaid(flow) {
  const a = (id) => { const i = flow.parts.findIndex((p) => p.id === id); return i < 0 ? null : 'P' + i }
  const mm = (s) => String(s || ' ').replace(/[;#\n]/g, ' ').trim() || ' '
  let o = 'sequenceDiagram\n'
  let depth = 0
  flow.parts.forEach((p, i) => (o += `  participant P${i} as ${mm(p.name)}\n`))
  for (const s of flow.steps) {
    const A = a(s.f), B = a(s.t), ind = '  ' + '  '.repeat(depth)
    if (s.k === 'msg' && A && B) o += `${ind}${A}->>${B}: ${mm(s.x)}\n`
    else if (s.k === 'ret' && A && B) o += `${ind}${A}-->>${B}: ${mm(s.x)}\n`
    else if (s.k === 'self' && A) o += `${ind}${A}->>${A}: ${mm(s.x)}\n`
    else if (s.k === 'note' && A) o += `${ind}Note over ${A}${B && B !== A ? ',' + B : ''}: ${mm(s.x)}\n`
    else if (s.k === 'opt' || s.k === 'alt' || s.k === 'loop') { o += `${ind}${s.k} ${mm(s.x)}\n`; depth++ }
    else if (s.k === 'else' && depth) o += `${'  ' + '  '.repeat(depth - 1)}else ${mm(s.x)}\n`
    else if (s.k === 'end' && depth) { depth--; o += `${'  ' + '  '.repeat(depth)}end\n` }
  }
  while (depth) { depth--; o += `${'  ' + '  '.repeat(depth)}end\n` }
  return o
}

/** Fluxo inicial; se vier um endpoint, já começa com a chamada dele. */
export function newFlow(endpoint) {
  const parts = [{ id: nid('q'), name: 'Cliente' }, { id: nid('q'), name: 'API' }, { id: nid('q'), name: 'Banco' }]
  const ok = endpoint && endpoint.outs.find((o) => /^2/.test(o.status))
  const [c, api, db] = parts.map((p) => p.id)
  return {
    id: nid('f'),
    name: endpoint ? `${endpoint.method} ${endpoint.path} — caminho feliz` : 'Novo fluxo',
    kind: 'feliz',
    ep: endpoint ? endpoint.id : '',
    parts,
    steps: [
      { id: nid('s'), k: 'msg', f: c, t: api, x: endpoint ? `${endpoint.method} ${endpoint.path}` : 'requisição' },
      { id: nid('s'), k: 'self', f: api, t: '', x: 'valida o corpo' },
      { id: nid('s'), k: 'msg', f: api, t: db, x: 'SELECT …' },
      { id: nid('s'), k: 'ret', f: db, t: api, x: 'resultado' },
      { id: nid('s'), k: 'ret', f: api, t: c, x: ok ? ok.status : '200' },
    ],
    expl: '',
  }
}

/** Escolhe remetente e destinatário prováveis para um passo novo, a partir do último. */
export function newStep(flow, kind) {
  const ps = flow.parts
  const last = [...flow.steps].reverse().find((s) => s.k === 'msg' || s.k === 'ret')
  let f = '', t = ''
  if (kind === 'msg') {
    f = last ? last.t : ps[0]?.id || ''
    const i = ps.findIndex((p) => p.id === f)
    t = (ps[i + 1] || ps[0] || {}).id || ''
    if (t === f && ps[1]) t = ps[1].id
  } else if (kind === 'ret') {
    f = last ? last.t : ps[1]?.id || ''
    t = last ? last.f : ps[0]?.id || ''
  } else if (kind === 'self' || kind === 'note') {
    f = last ? last.t : ps[0]?.id || ''
  }
  return { id: nid('s'), k: kind, f, t, x: '' }
}
