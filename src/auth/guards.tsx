import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'

export function Splash() {
  return (
    <div className="splash" role="status">
      Carregando…
    </div>
  )
}

/** Áreas logadas: sem sessão, vai para o login e volta para onde estava depois de entrar. */
export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <Splash />
  if (status === 'anonymous') return <Navigate to="/entrar" replace state={{ from: { pathname: location.pathname } }} />
  return <Outlet />
}

/** Telas de acesso: quem já está logado não precisa vê-las. */
export function PublicOnly() {
  const { status } = useAuth()
  if (status === 'loading') return <Splash />
  if (status === 'authenticated') return <Navigate to="/" replace />
  return <Outlet />
}
