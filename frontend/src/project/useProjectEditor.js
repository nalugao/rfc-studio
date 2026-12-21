import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api/client.js'
import { normContent } from '../lib/model.js'

const SAVE_DELAY = 800
const GROUP_MS = 1200

/**
 * Carrega um projeto, guarda o estado local e salva sozinho (debounce).
 *
 * - edit(fn, key): fn recebe uma cópia do conteúdo e do projeto para alterar.
 *   Edições seguidas com a mesma key (ex.: digitar no mesmo campo) viram um só passo de desfazer.
 * - Cada gravação manda a versão lida; se outro lugar gravou antes, o estado vira 'conflict'.
 */
export function useProjectEditor(id, onSaved, onExternalChange) {
  const [project, setProject] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | error | notfound
  const [save, setSave] = useState('saved') // saved | pending | saving | error | conflict
  const ref = useRef(null)
  const version = useRef(0)
  const past = useRef([])
  const lastKey = useRef({ key: null, at: 0 })
  const timer = useRef(null)
  const inFlight = useRef(false)
  const dirty = useRef(false)
  const savedCb = useRef(onSaved)
  savedCb.current = onSaved
  const externalCb = useRef(onExternalChange)
  externalCb.current = onExternalChange

  useEffect(() => {
    let alive = true
    setStatus('loading')
    setProject(null)
    past.current = []
    dirty.current = false
    api
      .project(id)
      .then((p) => {
        if (!alive) return
        const proj = { ...p, folderId: p.folderId || null, content: normContent(p.content) }
        ref.current = proj
        version.current = p.version
        setProject(proj)
        setStatus('ready')
        setSave('saved')
      })
      .catch((e) => alive && setStatus(e.status === 404 ? 'notfound' : 'error'))
    return () => {
      alive = false
    }
  }, [id])

  const doSave = useCallback(async () => {
    if (!ref.current || !dirty.current) return
    if (inFlight.current) {
      timer.current = setTimeout(doSave, 300)
      return
    }
    inFlight.current = true
    dirty.current = false
    setSave('saving')
    const p = ref.current
    try {
      const res = await api.saveProject(p.id, { name: p.name.trim() || 'Sem nome', folderId: p.folderId, content: p.content, version: version.current })
      version.current = res.version
      savedCb.current?.(res)
      setSave(dirty.current ? 'pending' : 'saved')
    } catch (e) {
      dirty.current = true
      if (e.code === 'RS000202') {
        setSave('conflict')
      } else {
        setSave('error')
        timer.current = setTimeout(doSave, 5000)
      }
    } finally {
      inFlight.current = false
    }
  }, [])

  const schedule = useCallback(() => {
    dirty.current = true
    setSave((s) => (s === 'conflict' ? s : 'pending'))
    clearTimeout(timer.current)
    timer.current = setTimeout(doSave, SAVE_DELAY)
  }, [doSave])

  const edit = useCallback(
    (fn, key) => {
      const cur = ref.current
      if (!cur) return
      const now = Date.now()
      if (!key || key !== lastKey.current.key || now - lastKey.current.at > GROUP_MS) {
        past.current.push(JSON.stringify(cur))
        if (past.current.length > 100) past.current.shift()
      }
      lastKey.current = { key, at: now }
      const next = structuredClone(cur)
      fn(next.content, next)
      ref.current = next
      setProject(next)
      schedule()
    },
    [schedule],
  )

  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (!prev) return false
    const p = JSON.parse(prev)
    ref.current = p
    setProject(p)
    lastKey.current = { key: null, at: 0 }
    schedule()
    return true
  }, [schedule])

  /** Conflito: descarta o que está aqui e carrega a versão do servidor. */
  const reloadFromServer = useCallback(async () => {
    clearTimeout(timer.current)
    const p = await api.project(id)
    const proj = { ...p, folderId: p.folderId || null, content: normContent(p.content) }
    ref.current = proj
    version.current = p.version
    dirty.current = false
    past.current = []
    setProject(proj)
    setSave('saved')
  }, [id])

  /** Conflito: mantém o que está aqui e grava por cima da versão do servidor. */
  const overwrite = useCallback(async () => {
    const p = await api.project(id)
    version.current = p.version
    dirty.current = true
    setSave('pending')
    doSave()
  }, [id, doSave])

  useEffect(() => {
    const warn = (e) => {
      if (dirty.current || inFlight.current) {
        doSave()
        e.preventDefault()
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      clearTimeout(timer.current)
      if (dirty.current) doSave()
    }
  }, [doSave])

  /*
   * Ao voltar para a aba: se o projeto mudou em outro lugar (outra aba, o Claude pelo MCP) e aqui não há
   * nada pendente, carrega a versão nova em silêncio, em vez de esperar um conflito na próxima gravação.
   */
  useEffect(() => {
    let checking = false
    const check = async () => {
      if (document.visibilityState !== 'visible' || checking || !ref.current || dirty.current || inFlight.current) return
      checking = true
      try {
        const p = await api.project(id)
        if (p.version > version.current && !dirty.current && !inFlight.current) {
          const proj = { ...p, folderId: p.folderId || null, content: normContent(p.content) }
          ref.current = proj
          version.current = p.version
          past.current = []
          setProject(proj)
          setSave('saved')
          savedCb.current?.(p)
          externalCb.current?.()
        }
      } catch {
        /* sem rede: tenta na próxima vez */
      } finally {
        checking = false
      }
    }
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [id])

  /** Grava agora o que estiver pendente. Devolve false se não deu (erro ou conflito). */
  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    for (let i = 0; i < 50 && (dirty.current || inFlight.current); i++) {
      if (inFlight.current) await new Promise((r) => setTimeout(r, 100))
      else {
        await doSave()
        if (dirty.current) return false
      }
    }
    return !dirty.current && !inFlight.current
  }, [doSave])

  return { project, status, save, edit, undo, reloadFromServer, overwrite, flush, currentVersion: () => version.current, canUndo: () => past.current.length > 0 }
}
