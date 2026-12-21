import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api/client.js'
import { normContent } from '../lib/model.js'
import { toMarkdown } from '../lib/markdown.js'
import { slugify } from '../lib/ids.js'
import { downloadText } from '../components/fields.jsx'
import { ThemeSelect } from '../components/ThemeSelect.jsx'
import { RfcPaper, printRfc } from '../project/RfcPaper.jsx'

/** RFC compartilhada por link: só leitura, sem login. */
export function PublicPage() {
  const { token } = useParams()
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  useEffect(() => {
    let alive = true
    api.publicProject(token)
      .then((d) => alive && setState({ status: 'ok', name: d.name, updatedAt: d.updatedAt, content: normContent(d.content) }))
      .catch((e) => alive && setState({ status: e.status === 404 ? 'notfound' : 'error' }))
    return () => { alive = false }
  }, [token])

  useEffect(() => {
    if (state.status === 'ok') document.title = `RFC — ${state.name}`
  }, [state])

  return (
    <div className="pub">
      <header className="top">
        <Link to="/" className="brand">RFC <b>Studio</b></Link>
        <span className="st">{state.status === 'ok' ? 'Somente leitura' : ''}</span>
        <ThemeSelect />
      </header>
      <main className="pub-main">
        {state.status === 'loading' && <p className="splash">Carregando…</p>}
        {state.status === 'notfound' && (
          <div className="welcome">
            <h2>Link indisponível</h2>
            <p>Este link não existe ou foi desligado por quem compartilhou.</p>
          </div>
        )}
        {state.status === 'error' && (
          <div className="welcome">
            <h2>Não consegui abrir a RFC.</h2>
            <button className="btn pri" onClick={() => window.location.reload()}>Tentar de novo</button>
          </div>
        )}
        {state.status === 'ok' && (
          <div className="vwrap">
            <div className="docbar">
              <p className="small">Atualizada em {new Date(state.updatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}. Quem compartilhou pode mudar a RFC a qualquer momento.</p>
              <div className="row">
                <button className="btn pri sm" onClick={() => printRfc(state.name)}>Baixar PDF</button>
                <button className="btn sm" onClick={() => downloadText(`rfc-${slugify(state.name)}.md`, toMarkdown(state.name, state.content))}>Baixar .md</button>
              </div>
            </div>
            <RfcPaper name={state.name} content={state.content} />
            <p className="pub-foot small">Feito com <Link to="/docs">RFC Studio</Link>, ferramenta aberta para planejar projetos antes do código.</p>
          </div>
        )}
      </main>
    </div>
  )
}
