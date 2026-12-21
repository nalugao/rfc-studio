import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useWorkspace } from '../workspace/WorkspaceContext.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { NewProjectModal } from '../components/NewProjectModal.jsx'

export function HomePage() {
  const { projects, folders, loading, error, reload } = useWorkspace()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const recent = [...projects].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 6)
  const folderName = (id) => folders.find((f) => f.id === id)?.name || 'Sem pasta'

  if (error)
    return (
      <div className="welcome">
        <h2>Não consegui carregar seus projetos.</h2>
        <p>{error.message}</p>
        <button className="btn pri" onClick={reload}>Tentar de novo</button>
      </div>
    )

  return (
    <div className="welcome">
      <h2>{projects.length ? `Olá, ${user?.name?.split(' ')[0]}.` : 'Organize o projeto antes do código.'}</h2>
      <p>
        {projects.length
          ? 'Continue de onde parou ou comece um projeto novo.'
          : 'Comece em branco, a partir do modelo de exemplo, ou importe um projeto exportado.'}
      </p>
      <div className="row">
        <button className="btn pri" onClick={() => setCreating(true)}>+ Novo projeto</button>
        {!projects.length && <Link className="btn" to="/docs">Como funciona</Link>}
      </div>
      {!loading && recent.length > 0 && (
        <>
          <h3 className="sech">Recentes</h3>
          <ul className="recent">
            {recent.map((p) => (
              <li key={p.id}>
                <Link to={`/p/${p.id}`}>
                  <b>{p.name}</b>
                  <span>{folderName(p.folderId)} · {p.updatedAt ? new Date(p.updatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {creating && <NewProjectModal onClose={() => setCreating(false)} onCreated={(p) => navigate(`/p/${p.id}`)} />}
    </div>
  )
}
