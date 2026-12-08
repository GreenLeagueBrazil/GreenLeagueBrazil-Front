import { useRef, useState, type FormEvent } from 'react'
import { meApi } from '../../api/endpoints'
import { ApiError } from '../../api/errors'
import { GoogleButton } from '../../components/GoogleButton'
import { Modal } from '../../components/Modal'
import { useToast } from '../../components/Toast'
import { Alert, Button, PasswordField } from '../../components/ui'
import { describeError } from '../../lib/messages'

interface ModalProps {
  onClose: () => void
  onDone: () => void
}

/**
 * Vincular o Google exige a senha atual: um access token roubado (vale 10 min) não pode plantar um login
 * permanente que sobreviveria à redefinição de senha. O servidor também avisa o dono por e-mail.
 */
export function LinkGoogleModal({ onClose, onDone }: ModalProps) {
  const { notify } = useToast()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // O callback do Google chega depois da digitação: lemos a senha por ref para nunca usar um valor velho.
  const passwordRef = useRef('')
  passwordRef.current = password

  async function onCredential(idToken: string) {
    setError(null)
    if (!passwordRef.current) {
      throw new ApiError({ status: 0, code: 'PASSWORD_REQUIRED', message: 'Digite sua senha antes de continuar com o Google.' })
    }
    setBusy(true)
    try {
      await meApi.linkGoogle(idToken, passwordRef.current)
      notify('Google vinculado', 'Agora você também pode entrar com a sua conta Google.')
      onDone()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Vincular conta Google"
      subtitle="Por segurança, confirme sua senha atual e escolha a conta Google a vincular."
      onClose={onClose}
      busy={busy}
      footer={
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          Cancelar
        </Button>
      }
    >
      {error && <Alert kind="error">{error}</Alert>}
      <PasswordField
        label="Sua senha atual"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <GoogleButton text="continue_with" onCredential={onCredential} onError={(e) => setError(describeError(e))} />
    </Modal>
  )
}

export function UnlinkGoogleModal({ onClose, onDone }: ModalProps) {
  const { notify } = useToast()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!password) return setError('Digite sua senha.')
    setError(null)
    setBusy(true)
    try {
      await meApi.unlinkGoogle(password)
      notify('Google desvinculado', 'Você continuará entrando com e-mail e senha.')
      onDone()
    } catch (e) {
      setError(describeError(e))
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Desvincular conta Google"
      subtitle="Você deixará de poder entrar com o Google. O acesso por e-mail e senha continua."
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" form="unlink-google-form" variant="danger" loading={busy}>
            Desvincular
          </Button>
        </>
      }
    >
      {error && <Alert kind="error">{error}</Alert>}
      <form id="unlink-google-form" onSubmit={onSubmit} noValidate>
        <PasswordField
          label="Confirme sua senha"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </form>
    </Modal>
  )
}
