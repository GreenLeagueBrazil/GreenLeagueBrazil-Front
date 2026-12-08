import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authApi } from '../api/endpoints'
import { ApiError } from '../api/errors'
import { useAuth } from '../auth/AuthContext'
import { useGoogleAuth } from '../auth/useGoogleAuth'
import { AuthLayout } from '../components/AuthLayout'
import { GoogleButton } from '../components/GoogleButton'
import { Alert, Button, PasswordField, TextField } from '../components/ui'
import { config } from '../config'
import { isEmail } from '../lib/validation'
import { describeError } from '../lib/messages'

interface LoginState {
  from?: { pathname: string }
  notice?: string
  email?: string
}

export function LoginPage() {
  const { signIn, sessionExpired, acknowledgeExpired } = useAuth()
  const navigate = useNavigate()
  const state = useLocation().state as LoginState | null
  const redirectTo = state?.from?.pathname ?? '/'
  const google = useGoogleAuth(redirectTo)

  const [email, setEmail] = useState(state?.email ?? '')
  const [password, setPassword] = useState('')
  const [emailError, setEmailError] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // O aviso de "sessão expirada" é mostrado uma vez.
  useEffect(() => () => acknowledgeExpired(), [acknowledgeExpired])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNeedsVerification(false)
    google.clearError()
    if (!isEmail(email)) {
      setEmailError('Informe um e-mail válido.')
      return
    }
    setEmailError(undefined)
    if (!password) {
      setError('Digite sua senha.')
      return
    }
    setSubmitting(true)
    try {
      const tokens = await authApi.login(email.trim(), password)
      signIn(tokens)
      navigate(redirectTo, { replace: true })
    } catch (e) {
      setNeedsVerification(e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED')
      setError(describeError(e))
      setPassword('')
    } finally {
      setSubmitting(false)
    }
  }

  const shownError = error ?? google.error

  return (
    <AuthLayout
      title="Entrar"
      lead="Que bom ter você de volta. Acesse sua conta para continuar."
      footer={
        <>
          Ainda não tem conta? <Link to="/cadastro">Criar conta</Link>
        </>
      }
    >
      {state?.notice && <Alert kind="success">{state.notice}</Alert>}
      {sessionExpired && <Alert kind="info">Sua sessão expirou. Entre novamente para continuar.</Alert>}
      {shownError && (
        <Alert kind="error">
          {shownError}
          {needsVerification && (
            <>
              {' '}
              <Link to="/verificar-email" state={{ email: email.trim() }}>
                Inserir código de verificação
              </Link>
            </>
          )}
        </Alert>
      )}

      <form onSubmit={onSubmit} noValidate>
        <TextField
          label="E-mail"
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={emailError}
          autoFocus={!state?.email}
        />
        <PasswordField
          label="Senha"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus={Boolean(state?.email)}
        />
        <div className="auth-row">
          <span />
          <Link to="/esqueci-senha" state={{ email: email.trim() }}>
            Esqueci minha senha
          </Link>
        </div>
        <Button type="submit" block loading={submitting}>
          Entrar
        </Button>
      </form>

      {config.googleClientId && (
        <>
          <div className="auth-divider">ou</div>
          <GoogleButton text="signin_with" onCredential={google.onCredential} onError={google.onError} />
        </>
      )}
    </AuthLayout>
  )
}
