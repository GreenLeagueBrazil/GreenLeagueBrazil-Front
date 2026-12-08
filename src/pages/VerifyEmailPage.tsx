import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authApi } from '../api/endpoints'
import { AuthLayout } from '../components/AuthLayout'
import { Alert, Button, TextField } from '../components/ui'
import { describeError } from '../lib/messages'
import { isEmail } from '../lib/validation'

const RESEND_COOLDOWN_SECONDS = 60

export function VerifyEmailPage() {
  const navigate = useNavigate()
  const state = useLocation().state as { email?: string; fresh?: boolean } | null
  const [email, setEmail] = useState(state?.email ?? '')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(
    state?.fresh ? 'Se o endereço puder ser cadastrado, você receberá um código de 6 dígitos em instantes.' : null,
  )
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState(state?.fresh ? RESEND_COOLDOWN_SECONDS : 0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setInfo(null)
    if (!isEmail(email)) return setError('Informe o e-mail usado no cadastro.')
    if (!/^\d{6}$/.test(code)) return setError('Digite os 6 dígitos do código.')
    setSubmitting(true)
    try {
      await authApi.verifyEmail(email.trim(), code)
      navigate('/entrar', { replace: true, state: { email: email.trim(), notice: 'E-mail confirmado! Agora é só entrar.' } })
    } catch (e) {
      setError(describeError(e))
      setCode('')
    } finally {
      setSubmitting(false)
    }
  }

  async function resend() {
    setError(null)
    if (!isEmail(email)) return setError('Informe o e-mail usado no cadastro.')
    setResending(true)
    try {
      await authApi.resendVerification(email.trim())
      setInfo('Se o endereço puder receber, enviamos um novo código. O anterior deixa de valer.')
      setCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (e) {
      setError(describeError(e))
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthLayout
      title="Confirme seu e-mail"
      lead="Digite o código de 6 dígitos que enviamos. Ele vale por 15 minutos."
      footer={<Link to="/entrar">Voltar para o login</Link>}
    >
      {info && <Alert kind="info">{info}</Alert>}
      {error && <Alert kind="error">{error}</Alert>}
      <form onSubmit={onSubmit} noValidate>
        {!state?.email && (
          <TextField
            label="E-mail"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
        <TextField
          label="Código de verificação"
          className="code-input"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          autoFocus
        />
        <Button type="submit" block loading={submitting}>
          Confirmar
        </Button>
      </form>
      <p className="auth-alt">
        Não chegou?{' '}
        <Button variant="ghost" small loading={resending} disabled={cooldown > 0} onClick={resend}>
          {cooldown > 0 ? `Reenviar em ${cooldown}s` : 'Reenviar código'}
        </Button>
      </p>
    </AuthLayout>
  )
}
