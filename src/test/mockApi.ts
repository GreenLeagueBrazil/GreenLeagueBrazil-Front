import { vi } from 'vitest'

export interface MockRequest {
  method: string
  path: string
  body: Record<string, unknown> | null
  headers: Record<string, string>
}

type Handler = (request: MockRequest) => Response | Promise<Response>

export const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

export const problem = (status: number, code: string, detail: string, extra: Record<string, unknown> = {}) =>
  json(status, { status, code, detail, ...extra })

export const noContent = () => new Response(null, { status: 204 })

export const tokens = (accessToken = 'access-1', displayName = 'Fulano de Tal') => ({
  accessToken,
  tokenType: 'Bearer',
  expiresIn: 600,
  user: { id: 'u1', displayName, roles: ['PARTICIPANT'] },
})

/**
 * Simula a API por "MÉTODO /caminho". Sem rota registrada responde 404 (e o teste enxerga a chamada em `calls`).
 * O refresh devolve 401 por padrão: quem abre a página sem cookie fica deslogado.
 */
export function mockApi(routes: Record<string, Handler> = {}) {
  const table: Record<string, Handler> = {
    'POST /api/v1/auth/refresh': () => problem(401, 'INVALID_REFRESH_TOKEN', 'Sessão expirada.'),
    ...routes,
  }
  const calls: MockRequest[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const request: MockRequest = {
      method: init.method ?? 'GET',
      path: url.pathname,
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null,
      headers: (init.headers ?? {}) as Record<string, string>,
    }
    calls.push(request)
    const handler = table[`${request.method} ${request.path}`]
    return handler ? handler(request) : problem(404, 'NOT_FOUND', 'Rota de teste não registrada.')
  })
  vi.stubGlobal('fetch', fetchMock)
  return {
    calls,
    called: (key: string) => calls.filter((c) => `${c.method} ${c.path}` === key),
  }
}
