import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../api/client.js'
import { emptyContent, normContent } from '../lib/model.js'

const WorkspaceContext = createContext(null)

/** Pastas e a lista de projetos (só metadados) do usuário logado. */
export function WorkspaceProvider({ children }) {
  const [folders, setFolders] = useState([])
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const reload = useCallback(async () => {
    try {
      const [f, p] = await Promise.all([api.folders(), api.projects()])
      setFolders(f)
      setProjects(p)
      setError(null)
    } catch (e) {
      setError(e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  const upsertProject = useCallback((p) => {
    const summary = { id: p.id, name: p.name, folderId: p.folderId || null, version: p.version, updatedAt: p.updatedAt }
    setProjects((list) => (list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? summary : x)) : [...list, summary]))
  }, [])

  const actions = useMemo(
    () => ({
      reload,
      upsertProject,
      async createFolder(name) {
        const f = await api.createFolder(name)
        setFolders((l) => [...l, f])
        return f
      },
      async renameFolder(id, name) {
        const f = await api.renameFolder(id, name)
        setFolders((l) => l.map((x) => (x.id === id ? f : x)))
      },
      async deleteFolder(id) {
        await api.deleteFolder(id)
        setFolders((l) => l.filter((x) => x.id !== id))
        setProjects((l) => l.map((p) => (p.folderId === id ? { ...p, folderId: null } : p)))
      },
      async createProject(name, folderId, content) {
        const p = await api.createProject({ name, folderId: folderId || null, content: content || emptyContent() })
        upsertProject(p)
        return p
      },
      /** Importa o JSON de um projeto exportado (desta versão ou da versão artifact). */
      async importProject(json, folderId) {
        const data = JSON.parse(json)
        const source = data.content && typeof data.content === 'object' ? data.content : data
        const name = String(data.name || 'Projeto importado').slice(0, 200)
        return actions.createProject(name, folderId, normContent(source))
      },
      async fromTemplate(key, folderId) {
        const p = await api.fromTemplate(key, folderId)
        upsertProject(p)
        return p
      },
      async duplicateProject(id) {
        const p = await api.duplicateProject(id)
        upsertProject(p)
        return p
      },
      async deleteProject(id) {
        await api.deleteProject(id)
        setProjects((l) => l.filter((x) => x.id !== id))
      },
    }),
    [reload, upsertProject],
  )

  const value = useMemo(() => ({ folders, projects, loading, error, ...actions }), [folders, projects, loading, error, actions])
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export const useWorkspace = () => useContext(WorkspaceContext)
