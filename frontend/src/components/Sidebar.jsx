import { useEffect, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useWorkspace } from '../workspace/WorkspaceContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { useToast } from './Toast.jsx'
import { ConfirmModal } from './Modal.jsx'
import { NewProjectModal } from './NewProjectModal.jsx'

const OPEN_KEY = 'rfcstudio:closedFolders'
const readClosed = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(OPEN_KEY)) || [])
  } catch {
    return new Set()
  }
}

export function Sidebar({ onNavigate }) {
  const ws = useWorkspace()
  const { user, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [closed, setClosed] = useState(readClosed)
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [creating, setCreating] = useState(null) // folderId | '' | null

  useEffect(() => localStorage.setItem(OPEN_KEY, JSON.stringify([...closed])), [closed])

  const toggle = (id) =>
    setClosed((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })

  const groups = ws.folders.map((f) => ({ f, ps: ws.projects.filter((p) => p.folderId === f.id) }))
  const loose = ws.projects.filter((p) => !p.folderId || !ws.folders.some((f) => f.id === p.folderId))
  if (loose.length) groups.push({ f: { id: '', name: 'Sem pasta' }, ps: loose })
  const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR')

  async function newFolder() {
    try {
      const f = await ws.createFolder('Nova pasta')
      setEditing(f.id)
    } catch (e) {
      toast(e.message)
    }
  }

  async function commitRename(f, value) {
    setEditing(null)
    const name = value.trim()
    if (!name || name === f.name) return
    try {
      await ws.renameFolder(f.id, name)
    } catch (e) {
      toast(e.message)
    }
  }

  function askDelete(f, count) {
    setConfirm({
      title: 'Excluir pasta',
      message: `Excluir a pasta “${f.name}”?${count ? ` ${count === 1 ? 'O projeto dela vai' : `Os ${count} projetos dela vão`} para “Sem pasta” — nenhum projeto é apagado.` : ''}`,
      confirmLabel: 'Excluir pasta',
      danger: true,
      onConfirm: () => ws.deleteFolder(f.id).then(() => toast('Pasta excluída')).catch((e) => toast(e.message)),
    })
  }

  return (
    <nav className="side" id="sidebar" aria-label="Pastas e projetos">
      <div className="side-head">
        <b>Pastas</b>
        <button type="button" className="sbtn" onClick={newFolder}>+ Pasta</button>
      </div>
      <div className="tree">
        {groups.map(({ f, ps }) => {
          const open = !closed.has(f.id || '_loose')
          return (
            <div className="fold" key={f.id || '_loose'}>
              <div className="frow">
                {editing === f.id ? (
                  <input
                    className="fren"
                    defaultValue={f.name}
                    autoFocus
                    onFocus={(e) => e.target.select()}
                    onBlur={(e) => commitRename(f, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.target.blur()
                      if (e.key === 'Escape') setEditing(null)
                    }}
                    aria-label="Nome da pasta"
                  />
                ) : (
                  <button type="button" className="ftog" onClick={() => toggle(f.id || '_loose')} aria-expanded={open}>
                    <span className="car">{open ? '▾' : '▸'}</span>
                    <span className="fname">{f.name}</span>
                    <small>{ps.length}</small>
                  </button>
                )}
                <span className="facts">
                  <button type="button" title="Novo projeto nesta pasta" aria-label={`Novo projeto em ${f.name}`} onClick={() => setCreating(f.id)}>+</button>
                  {f.id && (
                    <>
                      <button type="button" title="Renomear pasta" aria-label="Renomear pasta" onClick={() => setEditing(f.id)}>✎</button>
                      <button type="button" title="Excluir pasta" aria-label="Excluir pasta" onClick={() => askDelete(f, ps.length)}>×</button>
                    </>
                  )}
                </span>
              </div>
              {open && (
                <ul>
                  {ps.sort(byName).map((p) => (
                    <li key={p.id}>
                      <NavLink to={`/p/${p.id}`} className={({ isActive }) => 'pitem' + (isActive ? ' on' : '')} onClick={onNavigate}>
                        {p.name || 'Sem nome'}
                      </NavLink>
                    </li>
                  ))}
                  {!ps.length && <li className="sidenote">Pasta vazia</li>}
                </ul>
              )}
            </div>
          )
        })}
        {!groups.length && !ws.loading && <p className="sidenote">Crie uma pasta para agrupar projetos — por cliente, curso ou time.</p>}
      </div>
      <div className="side-foot">
        <button type="button" className="sbtn pri-s" onClick={() => setCreating('')}>+ Projeto</button>
        <div className="me">
          <span title={user?.email}>{user?.name}</span>
          <Link className="lnk-s" to="/conectar" onClick={onNavigate}>Conectar ao Claude</Link>
          <button
            type="button"
            className="lnk-s"
            onClick={() => {
              logout()
              navigate('/entrar')
            }}
          >
            Sair
          </button>
        </div>
      </div>
      {confirm && <ConfirmModal {...confirm} onClose={() => setConfirm(null)} />}
      {creating !== null && (
        <NewProjectModal
          folderId={creating}
          onClose={() => setCreating(null)}
          onCreated={(p) => {
            setCreating(null)
            onNavigate?.()
            navigate(`/p/${p.id}`)
          }}
        />
      )}
    </nav>
  )
}
