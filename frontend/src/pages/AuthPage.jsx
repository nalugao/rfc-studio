import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Field } from '../components/fields.jsx'
import { ThemeSelect } from '../components/ThemeSelect.jsx'

const STEPS = [
  ['Contexto', 'problema, garantias, escopo'],
  ['Banco de dados', 'tabelas e relacionamentos'],
  ['Endpoints', 'método, caminho, responsabilidade'],
  ['Fluxos', 'diagramas de sequência'],
  ['Erros', 'catálogo de retornos'],
  ['Documento', 'RFC pronta para revisar'],
]

export function AuthPage({ mode }) {
  const { status, login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [registrationEnabled, setRegistrationEnabled] = useState(true)
  const isRegister = mode === 'register'

  useEffect(() => {
    api.config().then((c) => setRegistrationEnabled(c.registrationEnabled)).catch(() => {})
  }, [])

  if (status === 'authenticated') return <Navigate to={location.state?.from || '/'} replace />

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (isRegister) await register(form.name, form.email, form.password)
      else await login(form.email, form.password)
      navigate(location.state?.from || '/', { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const fieldError = (f) => error?.details?.find((d) => d.field === f)?.message

  return (
    <div className="auth">
      <section className="auth-pitch">
        <p className="brand big">RFC <b>Studio</b></p>
        <h1>Organize o projeto antes do código.</h1>
        <p className="lead">Cada projeto segue a lógica de uma RFC: entender o problema, desenhar a solução, detalhar banco, rotas, fluxos e erros — e no fim o documento se monta sozinho.</p>
        <ol className="steps6">
          {STEPS.map(([a, b]) => (
            <li key={a}><b>{a}</b><span>{b}</span></li>
          ))}
        </ol>
        <p className="small-l"><Link to="/docs">Como funciona: documentação</Link> · Código aberto em <a href="https://github.com/nalugao/rfc-studio">github.com/nalugao/rfc-studio</a></p>
      </section>
      <section className="auth-card">
        <div className="auth-theme"><ThemeSelect /></div>
        <form onSubmit={submit} noValidate>
          <h2>{isRegister ? 'Criar conta' : 'Entrar'}</h2>
          {isRegister && (
            <Field label="Nome" hint={fieldError('name')}>
              <input value={form.name} onChange={set('name')} autoComplete="name" required maxLength={120} />
            </Field>
          )}
          <Field label="E-mail" hint={fieldError('email')}>
            <input type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
          </Field>
          <Field label="Senha" hint={fieldError('password') || (isRegister ? 'Mínimo de 8 caracteres' : null)}>
            <input type="password" value={form.password} onChange={set('password')} autoComplete={isRegister ? 'new-password' : 'current-password'} required minLength={isRegister ? 8 : undefined} />
          </Field>
          {error && <p className="err" role="alert">{error.message}</p>}
          <button className="btn pri full" disabled={busy || (isRegister && !registrationEnabled)}>
            {busy ? 'Aguarde…' : isRegister ? 'Criar conta' : 'Entrar'}
          </button>
          {isRegister ? (
            <p className="swap">Já tem conta? <Link to="/entrar">Entrar</Link></p>
          ) : registrationEnabled ? (
            <p className="swap">Primeira vez? <Link to="/cadastro">Criar conta</Link></p>
          ) : (
            <p className="swap">O cadastro de novas contas está desativado nesta instalação.</p>
          )}
        </form>
      </section>
    </div>
  )
}
