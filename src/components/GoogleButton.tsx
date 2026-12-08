import { useEffect, useRef, useState } from 'react'
import { authApi } from '../api/endpoints'
import { googleIdentity, loadGoogleIdentity } from '../auth/google'
import { config } from '../config'

interface GoogleButtonProps {
  text?: 'signin_with' | 'signup_with' | 'continue_with'
  /** Recebe o ID token do Google. Se lançar erro, `onError` é chamado. */
  onCredential: (idToken: string) => Promise<void> | void
  onError?: (error: unknown) => void
}

/** O nonce do servidor vale 5 min e é de uso único: renovamos antes de vencer e após cada uso. */
const NONCE_REFRESH_MS = 4 * 60 * 1000

/**
 * Botão oficial "Entrar com o Google". Cada exibição busca um nonce NOVO no servidor e o passa ao Google; o nonce
 * volta dentro do ID token e o servidor o consome uma única vez (token roubado não pode ser reaproveitado).
 * Sem VITE_GOOGLE_CLIENT_ID o componente não renderiza nada.
 */
export function GoogleButton({ text = 'continue_with', onCredential, onError }: GoogleButtonProps) {
  const slot = useRef<HTMLDivElement>(null)
  const credentialHandler = useRef(onCredential)
  const errorHandler = useRef(onError)
  credentialHandler.current = onCredential
  errorHandler.current = onError

  const [generation, setGeneration] = useState(0)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    if (!config.googleClientId) return
    let cancelled = false
    let timer: number | undefined

    async function mount() {
      try {
        await loadGoogleIdentity()
        const { nonce } = await authApi.socialNonce()
        const element = slot.current
        if (cancelled || !element) return
        const google = googleIdentity()
        google.initialize({
          client_id: config.googleClientId,
          nonce,
          ux_mode: 'popup',
          auto_select: false,
          callback: async ({ credential }) => {
            try {
              await credentialHandler.current(credential)
            } catch (error) {
              errorHandler.current?.(error)
            } finally {
              if (!cancelled) setGeneration((g) => g + 1) // o nonce foi usado: pede outro
            }
          },
        })
        element.replaceChildren()
        google.renderButton(element, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text,
          shape: 'pill',
          logo_alignment: 'left',
          width: Math.min(340, Math.max(220, element.clientWidth || 340)),
          locale: 'pt-BR',
        })
        setUnavailable(false)
        timer = window.setTimeout(() => setGeneration((g) => g + 1), NONCE_REFRESH_MS)
      } catch {
        if (!cancelled) setUnavailable(true)
      }
    }
    void mount()

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [generation, text])

  if (!config.googleClientId) return null
  return (
    <div className="social-slot">
      {unavailable ? <p className="social-note">Login com Google indisponível no momento.</p> : <div ref={slot} />}
    </div>
  )
}
