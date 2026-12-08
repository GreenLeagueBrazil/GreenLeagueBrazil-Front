export type Role = 'PARTICIPANT' | 'SUPPORT' | 'ROUND_OPERATOR' | 'FINANCE' | 'SECURITY' | 'AUDITOR' | 'SUPERADMIN'

export interface UserSummary {
  id: string
  displayName: string
  roles: Role[]
}

/** Resposta de login/refresh. O refresh token NÃO vem aqui: fica em cookie HttpOnly. */
export interface TokenResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  user: UserSummary
}

export interface Me {
  id: string
  email: string
  displayName: string
  roles: Role[]
  emailVerified: boolean
  createdAt: string
  hasPassword: boolean
  linkedProviders: string[]
}

export interface SessionInfo {
  id: string
  createdAt: string
  lastUsedAt: string
  ip: string | null
  userAgent: string | null
  current: boolean
}

export interface RegisterInput {
  email: string
  displayName: string
  password: string
  birthDate: string
  termsVersion: string
  privacyVersion: string
  rulesVersion: string
}

export type SocialLoginResponse =
  | ({ status: 'AUTHENTICATED' } & TokenResponse)
  | { status: 'PROFILE_REQUIRED'; signupToken: string; email: string; suggestedName: string | null; expiresIn: number }

export interface CompleteSignupInput {
  signupToken: string
  displayName: string
  birthDate: string
  cpf: string
  termsVersion: string
  privacyVersion: string
  rulesVersion: string
}
