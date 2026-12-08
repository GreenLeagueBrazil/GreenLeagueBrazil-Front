import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authApi, meApi } from './endpoints'
import { ApiError, NetworkError } from './errors'
import { __resetHttpForTests, refreshSession, setSessionListener, tokenStore } from './http'

const tokens = (accessToken: string) => ({
  accessToken,
  tokenType: 'Bearer',
  expiresIn: 600,
  user: { id: 'u1', displayName: 'Fulano', roles: ['PARTICIPANT'] },
})

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

const problem = (status: number, code: string, detail = 'erro') => json(status, { status, code, detail })

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>
function mockFetch(handler: Handler) {
  const fn = vi.fn((input: RequestInfo | URL, init: RequestInit = {}) => Promise.resolve(handler(String(input), init)))
  vi.stubGlobal('fetch', fn)
  return fn
}
const callsTo = (fn: ReturnType<typeof mockFetch>, suffix: string) =>
  fn.mock.calls.filter(([url]) => String(url).endsWith(suffix))
const authHeader = (init: RequestInit) => (init.headers as Record<string, string>).Authorization

beforeEach(() => {
  __resetHttpForTests()
  vi.unstubAllGlobals()
})

describe('sessão e renovação do access token', () => {
  it('renova uma vez no 401 e repete a requisição com o token novo', async () => {
    tokenStore.set('velho')
    const fetchMock = mockFetch((url, init) => {
      if (url.endsWith('/auth/refresh')) return json(200, tokens('novo'))
      return authHeader(init) === 'Bearer novo' ? json(200, { id: 'u1' }) : problem(401, 'UNAUTHENTICATED')
    })

    await expect(meApi.get()).resolves.toEqual({ id: 'u1' })

    expect(callsTo(fetchMock, '/auth/refresh')).toHaveLength(1)
    expect(tokenStore.get()).toBe('novo')
  })

  it('requisições simultâneas com token vencido causam UMA só renovação (reuso derrubaria a sessão)', async () => {
    tokenStore.set('velho')
    const fetchMock = mockFetch(async (url, init) => {
      if (url.endsWith('/auth/refresh')) {
        await new Promise((r) => setTimeout(r, 20)) // dá tempo de as outras chegarem
        return json(200, tokens('novo'))
      }
      return authHeader(init) === 'Bearer novo' ? json(200, []) : problem(401, 'UNAUTHENTICATED')
    })

    await Promise.all([meApi.sessions(), meApi.sessions(), meApi.sessions(), meApi.get()])

    expect(callsTo(fetchMock, '/auth/refresh')).toHaveLength(1)
  })

  it('o refresh envia o cookie (credentials) e o cabeçalho X-GL-Client, e nunca o token', async () => {
    tokenStore.set('velho')
    const fetchMock = mockFetch(() => json(200, tokens('novo')))
    await refreshSession()
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://api.test/api/v1/auth/refresh')
    expect(init.credentials).toBe('include')
    expect((init.headers as Record<string, string>)['X-GL-Client']).toBe('web')
    expect(authHeader(init)).toBeUndefined()
  })

  it('refresh recusado (401) desloga e a requisição falha sem entrar em laço', async () => {
    tokenStore.set('velho')
    const expired = vi.fn()
    setSessionListener({ onExpired: expired })
    const fetchMock = mockFetch((url) =>
      url.endsWith('/auth/refresh') ? problem(401, 'INVALID_REFRESH_TOKEN') : problem(401, 'UNAUTHENTICATED'),
    )

    await expect(meApi.get()).rejects.toMatchObject({ status: 401 })

    expect(expired).toHaveBeenCalledTimes(1)
    expect(tokenStore.get()).toBeNull()
    expect(callsTo(fetchMock, '/auth/refresh')).toHaveLength(1)
    expect(callsTo(fetchMock, '/me')).toHaveLength(1) // sem token novo, não repete
  })

  it('se mesmo com o token novo vier 401, para (uma única repetição)', async () => {
    tokenStore.set('velho')
    const fetchMock = mockFetch((url) =>
      url.endsWith('/auth/refresh') ? json(200, tokens('novo')) : problem(401, 'UNAUTHENTICATED'),
    )
    await expect(meApi.get()).rejects.toBeInstanceOf(ApiError)
    expect(callsTo(fetchMock, '/me')).toHaveLength(2)
    expect(callsTo(fetchMock, '/auth/refresh')).toHaveLength(1)
  })

  it('queda de rede ou 429 na renovação NÃO desloga a pessoa', async () => {
    tokenStore.set('velho')
    const expired = vi.fn()
    setSessionListener({ onExpired: expired })

    mockFetch((url) => (url.endsWith('/auth/refresh') ? problem(429, 'RATE_LIMITED') : problem(401, 'UNAUTHENTICATED')))
    await expect(meApi.get()).rejects.toMatchObject({ status: 429 })

    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(meApi.get()).rejects.toBeInstanceOf(NetworkError)

    expect(expired).not.toHaveBeenCalled()
    expect(tokenStore.get()).toBe('velho')
  })

  it('rotas públicas não enviam token nem tentam renovar no 401 (senha errada não é sessão expirada)', async () => {
    tokenStore.set('qualquer')
    const fetchMock = mockFetch(() => problem(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.'))

    await expect(authApi.login('a@b.com', 'errada')).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'E-mail ou senha inválidos.',
    })

    expect(callsTo(fetchMock, '/auth/refresh')).toHaveLength(0)
    expect(authHeader((fetchMock.mock.calls[0] as [string, RequestInit])[1])).toBeUndefined()
  })

  it('login guarda o access token só em memória', async () => {
    mockFetch(() => json(200, tokens('abc')))
    await authApi.login('a@b.com', 'senha-longa-123')
    expect(tokenStore.get()).toBe('abc')
    expect(localStorage.length + sessionStorage.length).toBe(0)
  })
})

describe('erros da API', () => {
  it('lê código, requestId, erros por campo e Retry-After', async () => {
    mockFetch(() =>
      json(
        429,
        { status: 429, code: 'RATE_LIMITED', detail: 'Muitas tentativas', requestId: 'r-1' },
        { 'Retry-After': '42' },
      ),
    )
    await expect(authApi.forgotPassword('a@b.com')).rejects.toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
      requestId: 'r-1',
      retryAfter: 42,
    })

    mockFetch(() =>
      json(400, { status: 400, code: 'VALIDATION_ERROR', detail: 'Dados inválidos.', errors: [{ field: 'email', message: 'inválido' }] }),
    )
    await expect(authApi.forgotPassword('x')).rejects.toMatchObject({ fieldErrors: [{ field: 'email', message: 'inválido' }] })
  })

  it('resposta sem JSON (ex.: erro de proxy) vira um erro genérico, sem quebrar', async () => {
    mockFetch(() => new Response('<html>502</html>', { status: 502 }))
    await expect(authApi.forgotPassword('a@b.com')).rejects.toMatchObject({ status: 502, code: 'HTTP_502' })
  })

  it('204 devolve undefined', async () => {
    tokenStore.set('t')
    mockFetch(() => new Response(null, { status: 204 }))
    await expect(meApi.revokeSession('id com/barra')).resolves.toBeUndefined()
  })

  it('logout limpa o token mesmo se o servidor falhar', async () => {
    tokenStore.set('t')
    mockFetch(() => problem(500, 'INTERNAL_ERROR'))
    await expect(authApi.logout()).rejects.toBeInstanceOf(ApiError)
    expect(tokenStore.get()).toBeNull()
  })
})
