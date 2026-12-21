import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useWorkspace } from '../workspace/WorkspaceContext.jsx'
import { useToast } from '../components/Toast.jsx'
import { ConfirmModal } from '../components/Modal.jsx'
import { downloadText } from '../components/fields.jsx'
import { slugify } from '../lib/ids.js'
import { checks } from '../lib/checks.js'
import { useProjectEditor } from './useProjectEditor.js'
import { ContextTab } from './ContextTab.jsx'
import { DatabaseTab } from './db/DatabaseTab.jsx'
import { EndpointsTab } from './EndpointsTab.jsx'
import { FlowsTab } from './flows/FlowsTab.jsx'
import { ErrorsTab } from './ErrorsTab.jsx'
import { DocumentTab } from './DocumentTab.jsx'
import { ShareDialog } from './ShareDialog.jsx'
import { HistoryDialog } from './HistoryDialog.jsx'

export const TABS = [
  ['contexto', 'Contexto'],
  ['banco', 'Banco de dados'],
  ['endpoints', 'Endpoints'],
  ['fluxos', 'Fluxos'],
  ['erros', 'Erros'],
  ['documento', 'Documento RFC'],
]

export function ProjectPage() {
  const { id, tab } = useParams()
  if (tab && !TABS.some(([k]) => k === tab)) return <Navigate to={`/p/${id}`} replace />
  return <ProjectEditor key={id} id={id} tab={tab || 'contexto'} />
}

const SAVE_LABEL = { saved: 'Tudo salvo', pending: 'Alterações não salvas…', saving: 'Salvando…', error: 'Erro ao salvar — tentando de novo', conflict: 'Conflito de versão' }

function ProjectEditor({ id, tab }) {
  const ws = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const editor = useProjectEditor(id, ws.upsertProject, () => toast('Projeto atualizado com mudanças feitas fora desta aba'))
  const { project, status, save, edit, undo } = editor
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [history, setHistory] = useState(false)
  const [slot, setSlot] = useState(null)

  useEffect(() => setSlot(document.getElementById('save-slot')), [])

  useEffect(() => {
    const onKey = (e) => {
      const inField = e.target.matches?.('input, textarea, select, [contenteditable]')
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !inField) {
        e.preventDefault()
        toast(undo() ? 'Desfeito' : 'Nada para desfazer')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, toast])

  const pending = useMemo(() => (project ? checks(project.content) : []), [project])

  if (status === 'loading') return <div className="welcome"><p>Abrindo projeto…</p></div>
  if (status === 'notfound') return <div className="welcome"><h2>Projeto não encontrado.</h2><p>Ele pode ter sido excluído.</p><Link className="btn" to="/">Voltar</Link></div>
  if (status === 'error') return <div className="welcome"><h2>Não consegui abrir o projeto.</h2><button className="btn pri" onClick={() => window.location.reload()}>Tentar de novo</button></div>

  const c = project.content
  const counts = {
    contexto: c.rfc.problem.trim() ? '✓' : '',
    banco: c.schema.tables.length || '',
    endpoints: c.endpoints.length || '',
    fluxos: c.flows.length || '',
    erros: c.errors.length || '',
    documento: pending.length || '✓',
  }
  const undoAction = { label: 'Desfazer', run: undo }
  const ctx = { project, content: c, edit, toast, undoAction, goTab: (t) => navigate(`/p/${id}/${t}`) }

  return (
    <div className={'project' + (tab === 'banco' ? ' full' : '')}>
      {slot && createPortal(<span className={save === 'error' || save === 'conflict' ? 'bad' : ''}>{SAVE_LABEL[save]}</span>, slot)}
      {save === 'conflict' && (
        <div className="banner" role="alert">
          <span>Este projeto foi alterado em outro lugar (outra aba ou dispositivo) depois que você abriu.</span>
          <button className="btn sm" onClick={() => editor.reloadFromServer().then(() => toast('Versão do servidor carregada'))}>Carregar a versão salva</button>
          <button className="btn sm" onClick={() => editor.overwrite()}>Manter a minha e gravar por cima</button>
        </div>
      )}
      <div className="phead">
        <input
          className="pname"
          value={project.name}
          onChange={(e) => edit((_, p) => (p.name = e.target.value), 'name')}
          aria-label="Nome do projeto"
          spellCheck={false}
          maxLength={200}
        />
        <label className="fld inline">
          <span>Pasta</span>
          <select value={project.folderId || ''} onChange={(e) => edit((_, p) => (p.folderId = e.target.value || null), 'folder')}>
            <option value="">Sem pasta</option>
            {ws.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
        <div className="pacts">
          <button className="btn sm" onClick={() => setHistory(true)}>Histórico</button>
          <button className="btn sm" onClick={() => setSharing(true)}>Compartilhar</button>
          <button className="btn sm" onClick={() => ws.duplicateProject(id).then((p) => { navigate(`/p/${p.id}`); toast('Projeto duplicado') }).catch((e) => toast(e.message))}>Duplicar</button>
          <button className="btn sm" onClick={() => downloadText(slugify(project.name) + '.json', JSON.stringify({ name: project.name, content: c }, null, 2), 'application/json')}>Exportar JSON</button>
          <button className="btn sm danger-t" onClick={() => setConfirmDelete(true)}>Excluir</button>
        </div>
      </div>
      <nav className="tabs" aria-label="Seções do projeto">
        {TABS.map(([k, l]) => (
          <Link key={k} to={`/p/${id}/${k}`} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined}>
            {l}
            {counts[k] !== '' && <span className={'cnt' + (k === 'documento' && pending.length ? ' warnc' : '')}>{counts[k]}</span>}
          </Link>
        ))}
      </nav>
      {tab === 'contexto' && <ContextTab {...ctx} />}
      {tab === 'banco' && <DatabaseTab {...ctx} />}
      {tab === 'endpoints' && <EndpointsTab {...ctx} />}
      {tab === 'fluxos' && <FlowsTab {...ctx} />}
      {tab === 'erros' && <ErrorsTab {...ctx} />}
      {tab === 'documento' && <DocumentTab {...ctx} pending={pending} />}
      {history && <HistoryDialog project={project} editor={editor} toast={toast} undoHint="Para voltar, restaure a versão “Antes de restaurar”." onClose={() => setHistory(false)} />}
      {sharing && <ShareDialog projectId={id} toast={toast} onClose={() => setSharing(false)} />}
      {confirmDelete && (
        <ConfirmModal
          title="Excluir projeto"
          message={`Excluir “${project.name}” com tudo dentro (contexto, banco, endpoints, fluxos e erros)? Isso não pode ser desfeito — exporte o JSON antes se quiser guardar uma cópia.`}
          confirmLabel="Excluir projeto"
          danger
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => ws.deleteProject(id).then(() => { navigate('/'); toast('Projeto excluído') }).catch((e) => toast(e.message))}
        />
      )}
    </div>
  )
}
