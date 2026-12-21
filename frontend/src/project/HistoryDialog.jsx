import { useEffect, useState } from 'react'
import { api } from '../api/client.js'
import { Modal } from '../components/Modal.jsx'
import { normContent } from '../lib/model.js'
import { RfcPaper } from './RfcPaper.jsx'

const when = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return 'agora'
  if (m < 60) return `há ${m} min`
  const h = Math.round(m / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.round(h / 24)
  return `há ${d} dia${d > 1 ? 's' : ''}`
}

/** Histórico do projeto: salvar versão nomeada, ver e restaurar. */
export function HistoryDialog({ project, editor, onClose, toast, undoHint }) {
  const [list, setList] = useState(null)
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState(null) // { summary, content } | { summary, loading }
  const [confirm, setConfirm] = useState(null)

  const load = () => api.versions(project.id).then(setList).catch((e) => { toast(e.message); onClose() })
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn) {
    setBusy(true)
    try { await fn() } catch (e) { toast(e.code === 'RS000202' ? 'O projeto mudou em outro lugar. Recarregue e tente de novo.' : e.message) } finally { setBusy(false) }
  }

  const saveNow = () => run(async () => {
    if (!(await editor.flush())) return toast('Não consegui gravar as últimas mudanças; tente de novo')
    await api.saveVersion(project.id, label.trim())
    setLabel('')
    toast('Versão salva')
    await load()
  })

  const open = (v) => {
    setView({ summary: v, loading: true })
    api.version(project.id, v.id).then((d) => setView({ summary: v, content: normContent(d.content), name: d.name })).catch((e) => { toast(e.message); setView(null) })
  }

  const restore = (v) => run(async () => {
    if (!(await editor.flush())) return toast('Não consegui gravar as últimas mudanças; tente de novo')
    await api.restoreVersion(project.id, v.id, editor.currentVersion())
    await editor.reloadFromServer()
    toast(`Versão de ${when(v.createdAt)} restaurada. ${undoHint}`)
    onClose()
  })

  const title = (v) => v.label || (v.auto ? 'Automática' : 'Versão salva')

  return (
    <Modal title="Histórico de versões" onClose={onClose} wide>
      {view ? (
        <>
          <div className="row between hist-bar">
            <button className="btn sm" onClick={() => setView(null)}>← Voltar à lista</button>
            <span className="small"><b>{title(view.summary)}</b> · {when(view.summary.createdAt)}</span>
            <button className="btn pri sm" disabled={busy || view.loading} onClick={() => setConfirm(view.summary)}>Restaurar esta versão</button>
          </div>
          {view.loading ? <p className="small">Carregando…</p> : <div className="hist-prev"><RfcPaper name={view.name} content={view.content} /></div>}
        </>
      ) : (
        <>
          <p className="desc">O app guarda sozinho o estado de antes quando você volta a editar depois de um tempo (as 50 mais recentes ficam). Salve uma versão com nome para marcar um momento, como “enviada para revisão”; essas não são apagadas.</p>
          <form className="row hist-new" onSubmit={(e) => { e.preventDefault(); saveNow() }}>
            <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="Nome da versão (opcional)" aria-label="Nome da versão" />
            <button type="submit" className="btn pri sm" disabled={busy}>Salvar versão</button>
          </form>
          {list === null && <p className="small">Carregando…</p>}
          {list?.length === 0 && <p className="small">Nenhuma versão ainda. A primeira automática aparece quando você editar o projeto.</p>}
          {list?.length > 0 && (
            <ul className="hist">
              {list.map((v) => (
                <li key={v.id}>
                  <div>
                    <b className={v.auto ? 'auto' : ''}>{title(v)}</b>
                    <span className="small">{when(v.createdAt)} · {ago(v.createdAt)}{v.name !== project.name ? ` · nome: ${v.name}` : ''}</span>
                  </div>
                  <span className="row">
                    <button className="btn sm" onClick={() => open(v)}>Ver</button>
                    <button className="btn sm" disabled={busy} onClick={() => setConfirm(v)}>Restaurar</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {confirm && (
        <div className="hist-confirm" role="alertdialog" aria-label="Confirmar restauração">
          <p>Restaurar <b>{title(confirm)}</b> de {when(confirm.createdAt)}? O estado atual vira uma versão antes (“Antes de restaurar”), então dá para voltar.</p>
          <div className="mrow">
            <button className="btn" onClick={() => setConfirm(null)}>Cancelar</button>
            <button className="btn pri" disabled={busy} onClick={() => { const v = confirm; setConfirm(null); restore(v) }}>Restaurar</button>
          </div>
        </div>
      )}
      {!view && <div className="mrow"><button className="btn" onClick={onClose}>Fechar</button></div>}
    </Modal>
  )
}
