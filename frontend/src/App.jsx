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

function AppLayout() {
  const [sideOpen, setSideOpen] = useState(false)
  return (
    <div className={'shell' + (sideOpen ? ' side-open' : '')}>
      <header className="top">
        <button type="button" className="sbtn only-m" onClick={() => setSideOpen((v) => !v)} aria-expanded={sideOpen} aria-label="Projetos">☰<span className="hide-s"> Projetos</span></button>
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
