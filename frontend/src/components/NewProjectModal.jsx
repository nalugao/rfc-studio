import { useEffect, useState } from 'react'
import { api } from '../api/client.js'
import { useWorkspace } from '../workspace/WorkspaceContext.jsx'
import { Modal } from './Modal.jsx'
import { Field } from './fields.jsx'

/** Novo projeto: em branco, a partir de um modelo ou importando um JSON. */
export function NewProjectModal({ folderId, onClose, onCreated }) {
  const ws = useWorkspace()
  const [mode, setMode] = useState('blank')
  const [name, setName] = useState('')
  const [folder, setFolder] = useState(folderId || '')
  const [json, setJson] = useState('')
  const [templates, setTemplates] = useState([])
  const [tpl, setTpl] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.templates().then((t) => {
      setTemplates(t)
      if (t[0]) setTpl(t[0].key)
    }).catch(() => {})
  }, [])

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      let p
      if (mode === 'blank') p = await ws.createProject(name.trim() || 'Novo projeto', folder)
      else if (mode === 'template') p = await ws.fromTemplate(tpl, folder)
      else p = await ws.importProject(json, folder)
      onCreated(p)
    } catch (err) {
      setError(err instanceof SyntaxError ? 'O texto colado não é um JSON válido.' : err.message)
    } finally {
      setBusy(false)
    }
  }

  async function readFile(file) {
    if (file) setJson(await file.text())
  }

  return (
    <Modal title="Novo projeto" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="seg" role="tablist">
          {[['blank', 'Em branco'], ['template', 'Modelo'], ['import', 'Importar JSON']].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>
          ))}
        </div>
        {mode === 'blank' && (
          <Field label="Nome do projeto">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: API de pagamentos" autoFocus maxLength={200} />
          </Field>
        )}
        {mode === 'template' && (
          <div className="tpls">
            {templates.map((t) => (
              <label key={t.key} className="opt">
                <input type="radio" name="tpl" value={t.key} checked={tpl === t.key} onChange={() => setTpl(t.key)} />
                <span className="t">{t.name}</span>
                <small>{t.description}</small>
              </label>
            ))}
            {!templates.length && <p className="desc">Nenhum modelo disponível.</p>}
          </div>
        )}
        {mode === 'import' && (
          <>
            <p className="desc">Cole o JSON de um projeto exportado pelo RFC Studio — inclusive da versão antiga, que rodava dentro do Claude — ou escolha o arquivo.</p>
            <textarea className="mono" style={{ minHeight: 200 }} value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} aria-label="JSON do projeto" />
            <input type="file" accept="application/json,.json" onChange={(e) => readFile(e.target.files[0])} aria-label="Arquivo JSON" />
          </>
        )}
        <Field label="Pasta" className="mt">
          <select value={folder} onChange={(e) => setFolder(e.target.value)}>
            <option value="">Sem pasta</option>
            {ws.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </Field>
        {error && <p className="err">{error}</p>}
        <div className="mrow">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn pri" disabled={busy || (mode === 'import' && !json.trim()) || (mode === 'template' && !tpl)}>
            {busy ? 'Criando…' : 'Criar projeto'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
