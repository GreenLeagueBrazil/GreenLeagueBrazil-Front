import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authApi } from '../api/endpoints'
import { ApiError } from '../api/errors'
import { AuthLayout } from '../components/AuthLayout'
import { Alert, Button, PasswordField } from '../components/ui'
import { describeError } from '../lib/messages'
import { validateNewPassword } from '../lib/validation'

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  // O token vem na URL do e-mail. Guardamos em memória e tiramos da barra de endereço (histórico, Referer).
  const [token] = useState(() => params.get('token') ?? '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [invalidLink, setInvalidLink] = useState(!token)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (params.has('token')) setParams({}, { replace: true })
  }, [params, setParams])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const problem = validateNewPassword(password)
    if (problem) return setFieldError(problem)
    if (password !== confirm) return setFieldError('As senhas não são iguais.')
    setFieldError(undefined)
    setSubmitting(true)
    try {
      await authApi.resetPassword(token, password)
      navigate('/entrar', {
        replace: true,
        state: { notice: 'Senha redefinida. Todos os dispositivos foram desconectados; entre com a nova senha.' },
      })
    } catch (e) {
      if (e instanceof ApiError && e.code === 'INVALID_TOKEN') setInvalidLink(true)
      else if (e instanceof ApiError && e.status === 422) setFieldError(e.message) // política de senha: o link continua válido
      else setError(describeError(e))
    } finally {
      setSubmitting(false)
    }
  }

  if (invalidLink) {
    return (
      <AuthLayout title="Link inválido" footer={<Link to="/entrar">Voltar para o login</Link>}>
        <Alert kind="error">Este link de redefinição é inválido, expirou ou já foi usado.</Alert>
        <Link className="button primary block" to="/esqueci-senha">
          Pedir um novo link
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Criar nova senha"
      lead="Escolha uma senha com pelo menos 10 caracteres. Ao concluir, você será desconectado de todos os dispositivos."
    >
      {error && <Alert kind="error">{error}</Alert>}
      <form onSubmit={onSubmit} noValidate>
        <PasswordField
          label="Nova senha"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldError}
          autoFocus
        />
        <PasswordField
          label="Repita a nova senha"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <Button type="submit" block loading={submitting}>
          Salvar nova senha
        </Button>
      </form>
    </AuthLayout>
  )
}
