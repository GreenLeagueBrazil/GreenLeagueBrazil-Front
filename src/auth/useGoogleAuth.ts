import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../api/endpoints'
import { describeError } from '../lib/messages'
import { useAuth } from './AuthContext'

/**
 * Fluxo "Entrar com o Google": conta já vinculada abre a sessão; primeira vez guarda a identidade verificada em
 * memória e leva a pessoa a completar o perfil (nome, nascimento, CPF e termos).
 */
export function useGoogleAuth(redirectTo = '/') {
  const { signIn, setPendingSignup } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  const onCredential = useCallback(
    async (idToken: string) => {
      setError(null)
      const result = await authApi.socialGoogle(idToken)
      if (result.status === 'AUTHENTICATED') {
        signIn(result)
        navigate(redirectTo, { replace: true })
      } else {
        setPendingSignup({
          signupToken: result.signupToken,
          email: result.email,
          suggestedName: result.suggestedName,
          expiresAt: Date.now() + result.expiresIn * 1000,
        })
        navigate('/concluir-cadastro')
      }
    },
    [signIn, setPendingSignup, navigate, redirectTo],
  )

  const onError = useCallback((e: unknown) => setError(describeError(e)), [])

  return { onCredential, onError, error, clearError: () => setError(null) }
}
