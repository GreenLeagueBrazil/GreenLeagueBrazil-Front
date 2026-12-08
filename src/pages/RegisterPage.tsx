import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authApi } from '../api/endpoints'
import { ApiError } from '../api/errors'
import { useGoogleAuth } from '../auth/useGoogleAuth'
import { AuthLayout } from '../components/AuthLayout'
import { GoogleButton } from '../components/GoogleButton'
import { Alert, Button, CheckField, PasswordField, TextField } from '../components/ui'
import { config } from '../config'
import { describeError, fieldErrorsOf } from '../lib/messages'
import { isEmail, maxBirthDate, validateBirthDate, validateDisplayName, validateNewPassword } from '../lib/validation'

type Errors = Partial<Record<'email' | 'displayName' | 'password' | 'birthDate' | 'terms', string>>

export function RegisterPage() {
  const navigate = useNavigate()
  const google = useGoogleAuth()
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    google.clearError()

    const found: Errors = {}
    if (!isEmail(email)) found.email = 'Informe um e-mail válido.'
    const nameError = validateDisplayName(displayName)
    if (nameError) found.displayName = nameError
    const passwordError = validateNewPassword(password)
    if (passwordError) found.password = passwordError
    const birthError = validateBirthDate(birthDate)
    if (birthError) found.birthDate = birthError
    if (!accepted) found.terms = 'Para criar a conta, aceite os termos.'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSubmitting(true)
    try {
      await authApi.register({
        email: email.trim(),
        displayName: displayName.trim(),
        password,
        birthDate,
        termsVersion: config.documents.terms,
        privacyVersion: config.documents.privacy,
        rulesVersion: config.documents.rules,
      })
      navigate('/verificar-email', { state: { email: email.trim(), fresh: true } })
    } catch (e) {
      const server = fieldErrorsOf(e)
      const next: Errors = {}
      if (server.email) next.email = server.email
      if (server.displayName) next.displayName = server.displayName
      if (server.password) next.password = server.password
      if (server.birthDate) next.birthDate = server.birthDate
      if (e instanceof ApiError) {
        if (e.code === 'DISPLAY_NAME_TAKEN' || e.code === 'INVALID_DISPLAY_NAME') next.displayName = e.message
        else if (e.code === 'UNDERAGE') next.birthDate = e.message
        else if (e.code === 'INVALID_EMAIL') next.email = e.message
        else if (e.code === 'WEAK_PASSWORD' || e.code === 'INVALID_PASSWORD') next.password = e.message
      }
      if (Object.keys(next).length > 0) setErrors(next)
      else setFormError(describeError(e))
    } finally {
      setSubmitting(false)
    }
  }

  const shownError = formError ?? google.error

  return (
    <AuthLayout
      title="Criar conta"
      lead="Leva menos de um minuto. Você receberá um código por e-mail para confirmar."
      footer={
        <>
          Já tem conta? <Link to="/entrar">Entrar</Link>
        </>
      }
    >
      {shownError && <Alert kind="error">{shownError}</Alert>}

      {config.googleClientId && (
        <>
          <GoogleButton text="signup_with" onCredential={google.onCredential} onError={google.onError} />
          <div className="auth-divider">ou cadastre com e-mail</div>
        </>
      )}

      <form onSubmit={onSubmit} noValidate>
        <TextField
          label="E-mail"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <TextField
          label="Nome de exibição"
          name="displayName"
          autoComplete="nickname"
          maxLength={30}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          error={errors.displayName}
          hint="Aparece nos rankings. De 3 a 30 caracteres."
        />
        <PasswordField
          label="Senha"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          hint="Mínimo de 10 caracteres. Uma frase longa é mais segura que uma senha complicada."
        />
        <TextField
          label="Data de nascimento"
          type="date"
          name="birthDate"
          autoComplete="bday"
          max={maxBirthDate()}
          min="1900-01-01"
          value={birthDate}
          onChange={(e) => setBirthDate(e.target.value)}
          error={errors.birthDate}
          hint={`Plataforma para maiores de ${config.minAge} anos.`}
        />
        <CheckField checked={accepted} onChange={(e) => setAccepted(e.target.checked)}>
          Li e aceito os <strong>Termos de Uso</strong>, a <strong>Política de Privacidade</strong> e as{' '}
          <strong>Regras do jogo</strong>.
        </CheckField>
        {errors.terms && (
          <div className="field">
            <div className="error" role="alert">
              {errors.terms}
            </div>
          </div>
        )}
        <Button type="submit" block loading={submitting}>
          Criar conta
        </Button>
      </form>
    </AuthLayout>
  )
}
