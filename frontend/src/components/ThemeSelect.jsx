import { useEffect, useState } from 'react'

const KEY = 'rfcstudio:theme'
const OPTIONS = [
  ['system', 'Sistema'],
  ['light', 'Claro'],
  ['dark', 'Escuro'],
]

export function readTheme() {
  try {
    const t = localStorage.getItem(KEY)
    return t === 'light' || t === 'dark' ? t : 'system'
  } catch {
    return 'system'
  }
}

/** Sem atributo, o CSS segue o sistema (light-dark); com data-theme, força claro ou escuro. */
export function applyTheme(theme) {
  const root = document.documentElement
  if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme)
  else root.removeAttribute('data-theme')
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#041b26' : '#f6fbfd')
}

export function ThemeSelect() {
  const [theme, setTheme] = useState(readTheme)
  useEffect(() => {
    applyTheme(theme)
    try {
      if (theme === 'system') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, theme)
    } catch {
      /* sem armazenamento: vale só nesta visita */
    }
  }, [theme])
  return (
    <select className="theme-sel" value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="Tema" title="Tema">
      {OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )
}
