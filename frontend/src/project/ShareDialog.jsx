import { useEffect, useState } from 'react'
import { api } from '../api/client.js'
import { Modal } from '../components/Modal.jsx'
import { copyText } from '../components/fields.jsx'

/** Liga, copia e desliga o link só leitura do projeto. */
export function ShareDialog({ projectId, onClose, toast }) {
  const [token, setToken] = useState(undefined) // undefined = carregando, null = desligado
  const [busy, setBusy] = useState(false)
  const url = token ? `${window.location.origin}/r/${token}` : ''

  useEffect(() => {
    api.share(projectId).then((d) => setToken(d.token || null)).catch((e) => { toast(e.message); onClose() })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, [projectId])

  async function run(fn) {
    setBusy(true)
    try { await fn() } catch (e) { toast(e.message) } finally { setBusy(false) }
  }
  const enable = () => run(async () => {
    const d = await api.enableShare(projectId)
    setToken(d.token)
    toast((await copyText(`${window.location.origin}/r/${d.token}`)) ? 'Link criado e copiado' : 'Link criado')
  })
  const disable = () => run(async () => {
    await api.disableShare(projectId)
    setToken(null)
    toast('Link desligado: quem tinha o endereço não consegue mais abrir')
  })

  return (
    <Modal title="Compartilhar por link" onClose={onClose}>
      <p className="desc">Quem tiver o link vê a RFC montada, como na aba Documento, sem precisar de conta e sem poder editar. Ela mostra sempre a versão salva mais recente.</p>
      {token === undefined && <p className="small">Carregando…</p>}
      {token === null && (
        <div className="mrow">
          <button className="btn" onClick={onClose}>Fechar</button>
          <button className="btn pri" disabled={busy} onClick={enable}>Criar link</button>
        </div>
      )}
      {token && (
        <>
          <label className="fld">
            <span>Link só leitura</span>
            <input className="mono" readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link só leitura" />
          </label>
          <p className="small">Desligar invalida este endereço na hora. Se ligar de novo, sai um link diferente.</p>
          <div className="mrow">
            <button className="btn danger-t left" disabled={busy} onClick={disable}>Desligar link</button>
            <a className="btn" href={url} target="_blank" rel="noreferrer">Abrir</a>
            <button className="btn pri" onClick={async () => toast((await copyText(url)) ? 'Link copiado' : 'Não consegui copiar')}>Copiar link</button>
          </div>
        </>
      )}
    </Modal>
  )
}
