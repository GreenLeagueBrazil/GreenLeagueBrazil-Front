import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { authApi } from '../api/endpoints'
import { ApiError } from '../api/errors'
import { useAuth } from '../auth/AuthContext'
import { AuthLayout } from '../components/AuthLayout'
import { Alert, Button, CheckField, TextField } from '../components/ui'
import { config } from '../config'
import { formatCpf, isValidCpf, onlyDigits } from '../lib/cpf'
import { describeError, fieldErrorsOf } from '../lib/messages'
import { maxBirthDate, suggestDisplayName, validateBirthDate, validateDisplayName } from '../lib/validation'

type Errors = Partial<Record<'displayName' | 'birthDate' | 'cpf' | 'terms', string>>

/** Segunda etapa do "Entrar com o Google" na primeira vez: a conta só nasce depois deste formulário. */
export function CompleteProfilePage() {
  const { pendingSignup, setPendingSignup, signIn } = useAuth()
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState(() => suggestDisplayName(pendingSignup?.suggestedName))
  const [birthDate, setBirthDate] = useState('')
  const [cpf, setCpf] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!pendingSignup || pendingSignup.expiresAt <= Date.now()) {
    return (
      <Navigate
        to="/entrar"
        replace
        state={{ notice: 'Seu cadastro com o Google expirou. Entre com o Google novamente.' }}
      />
    )
  }
  const pending = pendingSignup

  function backToLogin(notice?: string) {
    setPendingSignup(null)
    navigate('/entrar', { replace: true, state: notice ? { notice } : undefined })
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    const found: Errors = {}
    const nameError = validateDisplayName(displayName)
    if (nameError) found.displayName = nameError
    const birthError = validateBirthDate(birthDate)
    if (birthError) found.birthDate = birthError
    if (!isValidCpf(cpf)) found.cpf = 'CPF inválido.'
    if (!accepted) found.terms = 'Para criar a conta, aceite os termos.'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSubmitting(true)
    try {
      const tokens = await authApi.socialComplete({
        signupToken: pending.signupToken,
        displayName: displayName.trim(),
        birthDate,
        cpf: onlyDigits(cpf),
        termsVersion: config.documents.terms,
        privacyVersion: config.documents.privacy,
        rulesVersion: config.documents.rules,
      })
      setPendingSignup(null)
      signIn(tokens)
      navigate('/', { replace: true })
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.code === 'INVALID_SIGNUP_TOKEN') return backToLogin('Seu cadastro com o Google expirou. Entre novamente.')
        if (e.code === 'ACCOUNT_EXISTS_USE_PASSWORD' || e.code === 'SOCIAL_IDENTITY_IN_USE') {
          return backToLogin(e.message)
        }
      }
      const server = fieldErrorsOf(e)
      const next: Errors = {}
      if (server.displayName) next.displayName = server.displayName
      if (server.birthDate) next.birthDate = server.birthDate
      if (server.cpf) next.cpf = server.cpf
      if (e instanceof ApiError) {
        if (e.code === 'DISPLAY_NAME_TAKEN' || e.code === 'INVALID_DISPLAY_NAME') next.displayName = e.message
        else if (e.code === 'UNDERAGE') next.birthDate = e.message
        else if (e.code === 'INVALID_CPF' || e.code === 'CPF_UNAVAILABLE') next.cpf = e.message
      }
      if (Object.keys(next).length > 0) setErrors(next)
      else setFormError(describeError(e))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Quase lá"
      lead="Sua conta Google foi confirmada. Falta completar o perfil para começar a jogar."
      footer={
        <Button variant="ghost" small onClick={() => backToLogin()}>
          Cancelar e voltar
        </Button>
      }
    >
      {formError && <Alert kind="error">{formError}</Alert>}
      <form onSubmit={onSubmit} noValidate>
        <TextField label="E-mail (da sua conta Google)" value={pending.email} disabled readOnly />
        <TextField
          label="Nome de exibição"
          name="displayName"
          autoComplete="nickname"
          maxLength={30}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          error={errors.displayName}
          hint="Aparece nos rankings. De 3 a 30 caracteres."
          autoFocus
        />
        <div className="two-cols">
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
          />
          <TextField
            label="CPF"
            name="cpf"
            inputMode="numeric"
            autoComplete="off"
            placeholder="000.000.000-00"
            value={cpf}
            onChange={(e) => setCpf(formatCpf(e.target.value))}
            error={errors.cpf}
          />
        </div>
        <p className="field hint" style={{ marginTop: -4 }}>
          Plataforma para maiores de {config.minAge} anos. O CPF é usado para garantir uma conta por pessoa e não aparece
          para outros participantes.
        </p>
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
          Criar conta e entrar
        </Button>
      </form>
    </AuthLayout>
  )
}
