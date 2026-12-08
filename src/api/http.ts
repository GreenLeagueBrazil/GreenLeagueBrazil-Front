import { config } from '../config'
import { ApiError, NetworkError, type FieldError } from './errors'
import type { TokenResponse } from './types'

/**
 * Cliente HTTP da API.
 *
 * Sessão: o access token (JWT de 10 min) vive SÓ em memória; o refresh token fica em cookie HttpOnly que o
 * JavaScript nunca lê. Ao receber 401, renovamos a sessão UMA vez e repetimos a requisição.
 *
 * Regra crítica: o refresh token é rotativo e de uso único. Duas renovações simultâneas com o mesmo cookie são
 * tratadas pelo servidor como roubo e derrubam a sessão. Por isso:
 *  - dentro da aba há uma única renovação em andamento (todas as requisições esperam a mesma promessa);
 *  - entre abas, serializamos com Web Locks (a segunda aba espera e já usa o cookie novo).
 */

let accessToken: string | null = null
let refreshing: Promise<TokenResponse | null> | null = null

interface SessionListener {
  onRefreshed?: (tokens: TokenResponse) => void
  onExpired?: () => void
}
let listener: SessionListener = {}

export const tokenStore = {
  get: () => accessToken,
  set: (token: string) => {
    accessToken = token
  },
  clear: () => {
    accessToken = null
  },
}

export function setSessionListener(next: SessionListener) {
  listener = next
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** false = rota pública (login, cadastro...): não envia token e não tenta renovar a sessão em 401. */
  auth?: boolean
  /** Envia X-GL-Client (exigido por refresh e logout, que dependem do cookie). */
  client?: boolean
}

async function parseError(res: Response): Promise<ApiError> {
  let problem: { code?: string; detail?: string; requestId?: string; errors?: FieldError[] } = {}
  try {
    problem = await res.json()
  } catch {
    // corpo vazio ou não-JSON (ex.: erro de proxy)
  }
  const retry = Number(res.headers.get('Retry-After'))
  return new ApiError({
    status: res.status,
    code: problem.code ?? `HTTP_${res.status}`,
    message: problem.detail ?? 'Não foi possível concluir a operação. Tente novamente.',
    requestId: problem.requestId,
    fieldErrors: Array.isArray(problem.errors) ? problem.errors : [],
    retryAfter: Number.isFinite(retry) && retry > 0 ? retry : undefined,
  })
}

async function send(path: string, options: RequestOptions, token: string | null): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.client) headers['X-GL-Client'] = 'web'
  try {
    return await fetch(`${config.apiBaseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'include',
    })
  } catch {
    throw new NetworkError()
  }
}

export async function request<T = void>(path: string, options: RequestOptions = {}): Promise<T> {
  const auth = options.auth ?? true
  const tokenUsed = auth ? accessToken : null
  let res = await send(path, options, tokenUsed)

  if (res.status === 401 && auth) {
    // Outra requisição pode já ter renovado enquanto esta estava no ar: nesse caso só repetimos.
    const renewed =
      accessToken && accessToken !== tokenUsed ? accessToken : ((await refreshSession())?.accessToken ?? null)
    if (renewed) {
      res = await send(path, options, renewed) // uma única repetição: nunca em laço
    }
  }

  if (!res.ok) throw await parseError(res)
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

type LockManagerLike = { request: <R>(name: string, callback: () => Promise<R>) => Promise<R> }

/** Evita que duas abas renovem ao mesmo tempo com o mesmo cookie (o que o servidor trataria como roubo). */
function withCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = (navigator as Navigator & { locks?: LockManagerLike }).locks
  return locks ? locks.request('greenliga-refresh', fn) : fn()
}

async function doRefresh(): Promise<TokenResponse | null> {
  const res = await send('/api/v1/auth/refresh', { method: 'POST', client: true }, null)
  if (res.status === 401) {
    // Sessão morta (expirada, revogada ou reuso detectado): aí sim, deslogar.
    tokenStore.clear()
    listener.onExpired?.()
    return null
  }
  if (!res.ok) throw await parseError(res) // 429/5xx: NÃO desloga, a sessão pode estar perfeitamente válida
  const tokens = (await res.json()) as TokenResponse
  tokenStore.set(tokens.accessToken)
  listener.onRefreshed?.(tokens)
  return tokens
}

/** Renova a sessão pelo cookie. Devolve null se não há sessão válida. Chamadas simultâneas compartilham uma só. */
export function refreshSession(): Promise<TokenResponse | null> {
  refreshing ??= withCrossTabLock(doRefresh).finally(() => {
    refreshing = null
  })
  return refreshing
}

/** Só para testes: volta o módulo ao estado inicial. */
export function __resetHttpForTests() {
  accessToken = null
  refreshing = null
  listener = {}
}
