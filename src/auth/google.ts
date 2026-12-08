/** Tipos mínimos do Google Identity Services (https://developers.google.com/identity/gsi/web). */
interface GoogleCredentialResponse {
  credential: string
}

interface GoogleIdApi {
  initialize: (config: {
    client_id: string
    nonce: string
    callback: (response: GoogleCredentialResponse) => void
    ux_mode?: 'popup' | 'redirect'
    auto_select?: boolean
    use_fedcm_for_prompt?: boolean
  }) => void
  renderButton: (
    element: HTMLElement,
    options: {
      type?: 'standard' | 'icon'
      theme?: 'outline' | 'filled_blue' | 'filled_black'
      size?: 'large' | 'medium' | 'small'
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin'
      shape?: 'rectangular' | 'pill'
      logo_alignment?: 'left' | 'center'
      width?: number
      locale?: string
    },
  ) => void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdApi } }
  }
}

let scriptPromise: Promise<void> | null = null

/** Carrega o script do Google uma única vez. */
export function loadGoogleIdentity(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => {
      scriptPromise = null // permite tentar de novo
      script.remove()
      reject(new Error('Não foi possível carregar o login do Google.'))
    }
    document.head.appendChild(script)
  })
  return scriptPromise
}

export function googleIdentity(): GoogleIdApi {
  const api = window.google?.accounts?.id
  if (!api) throw new Error('Login do Google não carregado.')
  return api
}
