const env = import.meta.env

export const config = {
  /**
   * Em desenvolvimento a API roda em localhost:8080. Em produção o padrão é '' (mesma origem): o navegador chama
   * /api/... no próprio domínio do front e a função da Vercel (api/proxy.ts) repassa ao Render. Assim o cookie do
   * refresh token é "do mesmo site" e funciona no Safari/iPhone.
   */
  apiBaseUrl: (env.VITE_API_BASE_URL ?? (env.DEV ? 'http://localhost:8080' : '')).replace(/\/$/, ''),
  googleClientId: env.VITE_GOOGLE_CLIENT_ID ?? '',
  /** Versões vigentes dos documentos: devem coincidir com greenliga.registration.* no back (senão 409). */
  documents: { terms: '2026-01', privacy: '2026-01', rules: '2026-01' },
  minAge: 18,
} as const
