import { useLayoutEffect, useRef } from 'react'

/** Textarea que cresce com o texto. */
export function AutoTextarea({ value, onChange, minRows = 3, className = '', ...rest }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.max(el.scrollHeight + 2, minRows * 24 + 18) + 'px'
  }, [value, minRows])
  return <textarea ref={ref} className={'auto ' + className} value={value} onChange={(e) => onChange(e.target.value)} rows={minRows} {...rest} />
}

export function TextInput({ value, onChange, className = '', ...rest }) {
  return <input className={className} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" {...rest} />
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={'fld ' + className}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

/** Botões ↑ e × de itens de lista. */
export function ItemButtons({ index, onUp, onRemove, label = 'item' }) {
  return (
    <>
      <button type="button" className="ic xs" onClick={onUp} disabled={!index} aria-label={`Mover ${label} para cima`}>↑</button>
      <button type="button" className="ic xs" onClick={onRemove} aria-label={`Remover ${label}`}>×</button>
    </>
  )
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function downloadText(filename, text, type = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadBytes(filename, bytes, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([bytes], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
