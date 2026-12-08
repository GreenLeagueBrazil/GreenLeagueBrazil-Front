import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { authApi } from '../api/endpoints'
import { AuthLayout } from '../components/AuthLayout'
import { Alert, Button, TextField } from '../components/ui'
import { describeError } from '../lib/messages'
import { isEmail } from '../lib/validation'

export function ForgotPasswordPage() {
  const state = useLocation().state as { email?: string } | null
  const [email, setEmail] = useState(state?.email ?? '')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!isEmail(email)) return setError('Informe um e-mail válido.')
    setSubmitting(true)
    try {
      await authApi.forgotPassword(email.trim())
      setSent(true) // a resposta é sempre a mesma, exista a conta ou não
    } catch (e) {
      setError(describeError(e))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Esqueci minha senha"
      lead="Informe seu e-mail e enviaremos um link para criar uma nova senha."
      footer={<Link to="/entrar">Voltar para o login</Link>}
    >
      {sent ? (
        <Alert kind="success">
          Se existir uma conta com <strong>{email.trim()}</strong>, enviamos o link de redefinição. Ele vale por 30
          minutos e só pode ser usado uma vez. Confira também a caixa de spam.
        </Alert>
      ) : (
        <>
          {error && <Alert kind="error">{error}</Alert>}
          <form onSubmit={onSubmit} noValidate>
            <TextField
              label="E-mail"
              type="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
            />
            <Button type="submit" block loading={submitting}>
              Enviar link
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  )
}
