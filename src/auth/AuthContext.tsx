import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { authApi } from '../api/endpoints'
import { refreshSession, setSessionListener } from '../api/http'
import type { TokenResponse, UserSummary } from '../api/types'

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated'

/** Identidade já validada pelo Google, esperando a pessoa completar o perfil. Fica só em memória. */
export interface PendingSignup {
  signupToken: string
  email: string
  suggestedName: string | null
  expiresAt: number
}

interface AuthContextValue {
  status: AuthStatus
  user: UserSummary | null
  /** true quando a sessão caiu sozinha (e não por clique em "Sair"): a tela de login explica. */
  sessionExpired: boolean
  pendingSignup: PendingSignup | null
  signIn: (tokens: TokenResponse) => void
  signOut: () => Promise<void>
  signOutEverywhere: () => Promise<void>
  setPendingSignup: (pending: PendingSignup | null) => void
  acknowledgeExpired: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<UserSummary | null>(null)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [pendingSignup, setPendingSignup] = useState<PendingSignup | null>(null)
  const wasAuthenticated = useRef(false)

  const markAuthenticated = useCallback((summary: UserSummary) => {
    wasAuthenticated.current = true
    setUser(summary)
    setStatus('authenticated')
    setSessionExpired(false)
  }, [])

  const markAnonymous = useCallback(() => {
    wasAuthenticated.current = false
    setUser(null)
    setStatus('anonymous')
  }, [])

  useEffect(() => {
    let active = true
    setSessionListener({
      onRefreshed: (tokens) => {
        if (active) setUser(tokens.user) // papéis podem ter mudado
      },
      onExpired: () => {
        if (!active) return
        const hadSession = wasAuthenticated.current
        markAnonymous()
        if (hadSession) setSessionExpired(true)
      },
    })
    // Recupera a sessão ao abrir/recarregar a página: o access token vive só em memória, o cookie de refresh
    // sobrevive. É seguro rodar duas vezes (React StrictMode): as chamadas compartilham uma única renovação.
    refreshSession()
      .then((tokens) => {
        if (!active) return
        if (tokens) markAuthenticated(tokens.user)
        else markAnonymous()
      })
      .catch(() => {
        if (active) markAnonymous() // sem rede no início: mostra o login; o cookie continua válido
      })
    return () => {
      active = false
      setSessionListener({})
    }
  }, [markAuthenticated, markAnonymous])

  const signIn = useCallback((tokens: TokenResponse) => markAuthenticated(tokens.user), [markAuthenticated])

  const signOut = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // Mesmo que o servidor não responda, esta aba esquece o token. O cookie expira sozinho.
    }
    markAnonymous()
  }, [markAnonymous])

  const signOutEverywhere = useCallback(async () => {
    try {
      await authApi.logoutAll()
    } finally {
      markAnonymous()
    }
  }, [markAnonymous])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionExpired,
      pendingSignup,
      signIn,
      signOut,
      signOutEverywhere,
      setPendingSignup,
      acknowledgeExpired: () => setSessionExpired(false),
    }),
    [status, user, sessionExpired, pendingSignup, signIn, signOut, signOutEverywhere],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fora do AuthProvider')
  return ctx
}
