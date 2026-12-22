import { useState } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext.jsx'
import { WorkspaceProvider } from './workspace/WorkspaceContext.jsx'
import { ToastProvider } from './components/Toast.jsx'
import { Sidebar } from './components/Sidebar.jsx'
import { AuthPage } from './pages/AuthPage.jsx'
import { HomePage } from './pages/HomePage.jsx'
import { ProjectPage } from './project/ProjectPage.jsx'
import { ThemeSelect } from './components/ThemeSelect.jsx'
import { PublicPage } from './pages/PublicPage.jsx'
import { DocsPage } from './pages/DocsPage.jsx'
import { ConnectPage } from './pages/ConnectPage.jsx'

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/entrar" element={<AuthPage mode="login" />} />
          <Route path="/cadastro" element={<AuthPage mode="register" />} />
          <Route path="/r/:token" element={<PublicPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route element={<RequireAuth />}>
            <Route element={<AppLayout />}>
              <Route index element={<HomePage />} />
              <Route path="/p/:id" element={<ProjectPage />} />
              <Route path="/p/:id/:tab" element={<ProjectPage />} />
              <Route path="/conectar" element={<ConnectPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  )
}

function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'checking') return <div className="splash">Carregando…</div>
  if (status !== 'authenticated') return <Navigate to="/entrar" replace state={{ from: location.pathname }} />
  return (
    <WorkspaceProvider>
      <Outlet />
    </WorkspaceProvider>
  )
}

const SIDE_KEY = 'rfcstudio:side-collapsed'

function AppLayout() {
  const [sideOpen, setSideOpen] = useState(false)
  // no computador, a lateral das pastas pode ser recolhida (fica salvo neste navegador)
  const [collapsed, setCollapsedState] = useState(() => { try { return localStorage.getItem(SIDE_KEY) === '1' } catch { return false } })
  const setCollapsed = (v) => { setCollapsedState(v); try { localStorage.setItem(SIDE_KEY, v ? '1' : '0') } catch { /* só nesta visita */ } }
  return (
    <div className={'shell' + (sideOpen ? ' side-open' : '') + (collapsed ? ' side-collapsed' : '')}>
      <header className="top">
        <button type="button" className="sbtn only-m" onClick={() => setSideOpen((v) => !v)} aria-expanded={sideOpen} aria-label="Projetos">☰<span className="hide-s"> Projetos</span></button>
        <button type="button" className="sidetoggle only-d" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-controls="sidebar" title={collapsed ? 'Mostrar pastas e projetos' : 'Recolher pastas e projetos'}>
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M7.5 3.5v13" stroke="currentColor" strokeWidth="1.5" />{collapsed ? <path d="M11 8l2 2-2 2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M13 8l-2 2 2 2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />}</svg>
          <span className="sr">{collapsed ? 'Mostrar pastas' : 'Recolher pastas'}</span>
        </button>
        <a href="/" className="brand">RFC <b>Studio</b></a>
        <span id="save-slot" className="st" />
        <Link to="/docs" className="help" title="Documentação">Ajuda</Link>
        <ThemeSelect />
      </header>
      <div className="app">
        <Sidebar onNavigate={() => setSideOpen(false)} />
        <main className="main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
