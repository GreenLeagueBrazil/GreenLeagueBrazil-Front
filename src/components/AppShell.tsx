import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { initials } from '../lib/format'

const NAV = [
  { to: '/', label: 'Visão geral', icon: '⌂', end: true },
  { to: '/configuracoes', label: 'Configurações', icon: '⚙', end: false },
] as const

const TITLES: Record<string, string> = { '/': 'Visão geral', '/configuracoes': 'Configurações' }

/** Casca das áreas logadas: menu lateral (desktop), barra inferior (celular) e barra superior. */
export function AppShell() {
  const { user, signOut } = useAuth()
  const { pathname } = useLocation()
  const name = user?.displayName ?? ''

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandmark">GL</div>
          <div>
            <div className="brandname">green league</div>
            <div className="brandtag">futebol + estratégia</div>
          </div>
        </div>
        <div className="navlabel">Jogo</div>
        <nav className="nav" aria-label="Principal">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `navlink ${isActive ? 'active' : ''}`}>
              <span className="navicon" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebottom">
          <div className="sideprofile">
            <div className="avatar" aria-hidden="true">
              {initials(name)}
            </div>
            <div className="who">
              <div className="name">{name}</div>
              <div className="plan">Conta gratuita</div>
            </div>
            <button type="button" className="sidelogout" onClick={() => void signOut()}>
              Sair
            </button>
          </div>
        </div>
      </aside>

      <div className="content">
        <header className="topbar">
          <div className="mobilebrand">
            <div className="brandmark">GL</div>
            <span>green league</span>
          </div>
          <div className="crumb">
            Green League <span style={{ padding: '0 8px', color: '#bbc5b9' }}>/</span>
            <strong>{TITLES[pathname] ?? ''}</strong>
          </div>
          <button type="button" className="button ghost small mobile-logout" onClick={() => void signOut()}>
            Sair
          </button>
        </header>
        <main className="main">
          <Outlet />
        </main>
      </div>

      <nav className="mobilebottom" aria-label="Principal (celular)">
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <span className="mi" aria-hidden="true">
              {item.icon}
            </span>
            <span>{item.label === 'Visão geral' ? 'Início' : 'Config.'}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
