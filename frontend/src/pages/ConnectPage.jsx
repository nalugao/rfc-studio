import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client.js'
import { useToast } from '../components/Toast.jsx'
import { copyText } from '../components/fields.jsx'

const when = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca')
const PATH_KEY = 'rfcstudio:mcp-path'

/** Tokens de acesso pessoais e o passo a passo para usar o RFC Studio pelo Claude Code (MCP). */
export function ConnectPage() {
  const toast = useToast()
  const [list, setList] = useState(null)
  const [name, setName] = useState('Claude Code')
  const [created, setCreated] = useState(null) // { token, name } — só nesta tela, uma vez
  const [busy, setBusy] = useState(false)
  const [folder, setFolderState] = useState(() => localStorage.getItem(PATH_KEY) || '~/rfc-studio')
  const setFolder = (v) => { setFolderState(v); localStorage.setItem(PATH_KEY, v) }

  const load = () => api.tokens().then(setList).catch((e) => toast(e.message))
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function create(e) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      const t = await api.createToken(name.trim())
      setCreated(t)
      await load()
    } catch (err) {
      toast(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function revoke(t) {
    try {
      await api.revokeToken(t.id)
      if (created?.id === t.id) setCreated(null)
      toast(`Token "${t.name}" apagado: ele para de funcionar na hora`)
      await load()
    } catch (err) {
      toast(err.message)
    }
  }

  const dir = folder.trim().replace(/\/+$/, '') || '~/rfc-studio'
  const token = created?.token || 'COLE_O_TOKEN_AQUI'
  const cmd = `claude mcp add rfc-studio -s user -e RFC_STUDIO_URL=${window.location.origin} -e RFC_STUDIO_TOKEN=${token} -- node ${dir}/mcp/server.js`
  const setup = `git clone https://github.com/nalugao/rfc-studio.git ${dir}\ncd ${dir}/mcp && npm install`
  const copy = async (text, what) => toast((await copyText(text)) ? `${what} copiado` : 'Não consegui copiar')

  return (
    <div className="vwrap narrow">
      <div className="vhead">
        <div>
          <h2>Conectar ao Claude</h2>
          <p>Com isto, o Claude Code (no terminal) lê e edita seus projetos do RFC Studio: você pede “crie a RFC de um sistema de biblioteca” e ele monta tabelas, rotas, fluxos e erros aqui. <Link to="/docs#claude">Como funciona</Link></p>
        </div>
      </div>

      <section className="card">
        <h3>1. Crie um token de acesso</h3>
        <p className="hint2">O token é a chave que o Claude usa no lugar da sua senha. Ele lê e edita projetos, mas não troca senha, não cria outros tokens, não exclui projetos e não cria links públicos: isso fica só com o login no navegador. Apague quando quiser.</p>
        <form className="row mt" onSubmit={create}>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Nome do token" placeholder="Ex.: Claude Code no notebook" className="grow" />
          <button className="btn pri" disabled={busy || !name.trim()}>Criar token</button>
        </form>
        {created && (
          <div className="newtok" role="status">
            <p><b>Copie agora:</b> por segurança, este token não aparece de novo. Se perder, é só criar outro.</p>
            <div className="row">
              <code className="tokv">{created.token}</code>
              <button className="btn sm" onClick={() => copy(created.token, 'Token')}>Copiar</button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <h3>2. Baixe o servidor MCP</h3>
        <p className="hint2">É um programa pequeno que roda no seu computador e faz a ponte entre o Claude Code e o RFC Studio. Precisa de Node 20 ou mais novo. Faça uma vez só.</p>
        <label className="fld mt"><span>Pasta onde fica o código</span><input className="mono" value={folder} onChange={(e) => setFolder(e.target.value)} spellCheck={false} /></label>
        <div className="cmd"><pre>{setup}</pre><button className="btn sm" onClick={() => copy(setup, 'Comando')}>Copiar</button></div>
      </section>

      <section className="card">
        <h3>3. Adicione ao Claude Code</h3>
        <p className="hint2">Rode no terminal. {created ? 'O comando já leva o token que você acabou de criar.' : 'Troque COLE_O_TOKEN_AQUI pelo seu token (ou crie um acima, que ele entra aqui sozinho).'} O <code>-s user</code> deixa o RFC Studio disponível em qualquer pasta.</p>
        <div className="cmd"><pre>{cmd}</pre><button className="btn sm" onClick={() => copy(cmd, 'Comando')}>Copiar</button></div>
        <p className="hint2 mt">Confira com <code>claude mcp list</code>. Depois, é só pedir no Claude Code, por exemplo:</p>
        <ul className="asks">
          <li>“Liste meus projetos do RFC Studio.”</li>
          <li>“Crie no RFC Studio a RFC de um sistema de biblioteca, com empréstimo e devolução de livros.”</li>
          <li>“Revise a RFC de reservas e me diga o que está faltando.”</li>
          <li>“Gere a migração SQL do projeto Biblioteca e salve em src/main/resources/db/migration.”</li>
        </ul>
        <p className="hint2">Se este app estiver aberto enquanto o Claude edita, ele se atualiza quando você voltar para a aba. Antes de mudanças grandes, o Claude pode salvar uma versão no histórico para você voltar.</p>
      </section>

      <section className="card">
        <h3>Seus tokens</h3>
        {list === null && <p className="small">Carregando…</p>}
        {list?.length === 0 && <p className="small">Nenhum token ainda.</p>}
        {list?.length > 0 && (
          <ul className="toks">
            {list.map((t) => (
              <li key={t.id}>
                <div>
                  <b>{t.name}</b>
                  <span className="small"><code>{t.prefix}…</code> · criado em {when(t.createdAt)} · último uso: {when(t.lastUsedAt)}</span>
                </div>
                <button className="btn sm danger-t" onClick={() => revoke(t)}>Apagar</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
