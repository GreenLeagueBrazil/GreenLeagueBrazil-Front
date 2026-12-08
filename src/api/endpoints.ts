import { request, tokenStore } from './http'
import type {
  CompleteSignupInput,
  Me,
  RegisterInput,
  SessionInfo,
  SocialLoginResponse,
  TokenResponse,
} from './types'

function accept<T extends { accessToken: string }>(tokens: T): T {
  tokenStore.set(tokens.accessToken)
  return tokens
}

export const authApi = {
  login: async (email: string, password: string) =>
    accept(
      await request<TokenResponse>('/api/v1/auth/login', { method: 'POST', body: { email, password }, auth: false }),
    ),

  register: (input: RegisterInput) => request('/api/v1/auth/register', { method: 'POST', body: input, auth: false }),

  verifyEmail: (email: string, code: string) =>
    request('/api/v1/auth/verify-email', { method: 'POST', body: { email, code }, auth: false }),

  resendVerification: (email: string) =>
    request('/api/v1/auth/resend-verification', { method: 'POST', body: { email }, auth: false }),

  forgotPassword: (email: string) =>
    request('/api/v1/auth/password/forgot', { method: 'POST', body: { email }, auth: false }),

  resetPassword: (token: string, newPassword: string) =>
    request('/api/v1/auth/password/reset', { method: 'POST', body: { token, newPassword }, auth: false }),

  /** Encerra a sessão atual. O cookie é limpo pelo servidor. */
  logout: async () => {
    try {
      await request('/api/v1/auth/logout', { method: 'POST', client: true, auth: false })
    } finally {
      tokenStore.clear()
    }
  },

  logoutAll: async () => {
    try {
      await request('/api/v1/auth/logout-all', { method: 'POST' })
    } finally {
      tokenStore.clear()
    }
  },

  socialNonce: () =>
    request<{ nonce: string; expiresIn: number }>('/api/v1/auth/social/nonce', { method: 'POST', auth: false }),

  socialGoogle: async (idToken: string) => {
    const res = await request<SocialLoginResponse>('/api/v1/auth/social/google', {
      method: 'POST',
      body: { idToken },
      auth: false,
    })
    return res.status === 'AUTHENTICATED' ? accept(res) : res
  },

  socialComplete: async (input: CompleteSignupInput) =>
    accept(
      await request<{ status: 'AUTHENTICATED' } & TokenResponse>('/api/v1/auth/social/google/complete', {
        method: 'POST',
        body: input,
        auth: false,
      }),
    ),
}

export const meApi = {
  get: () => request<Me>('/api/v1/me'),
  sessions: () => request<SessionInfo[]>('/api/v1/me/sessions'),
  revokeSession: (id: string) => request(`/api/v1/me/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  linkGoogle: (idToken: string, password: string) =>
    request('/api/v1/me/identities/google', { method: 'POST', body: { idToken, password } }),
  unlinkGoogle: (password: string) =>
    request('/api/v1/me/identities/google/unlink', { method: 'POST', body: { password } }),
}
