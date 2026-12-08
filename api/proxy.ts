import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Proxy da API (função da Vercel). O navegador chama /api/v1/... no domínio do front; esta função repassa ao Render.
 *
 * Por que existe, em vez de o navegador falar direto com o Render:
 *  1. Cookie: front (vercel.app) e API (onrender.com) são sites diferentes, então o cookie do refresh token seria
 *     "de terceiros" e Safari/iPhone e Firefox o bloqueiam. Pelo proxy tudo é um site só e o cookie fica SameSite=Strict.
 *  2. IP real: o rate limit da API precisa do IP da pessoa, não do IP da Vercel. A Vercel informa o IP verdadeiro
 *     (x-vercel-forwarded-for, que o cliente não consegue forjar) e esta função o repassa junto com um segredo
 *     compartilhado; a API só confia no IP informado se o segredo conferir.
 *
 * Só repassa cabeçalhos de uma lista fixa: o cliente nunca consegue injetar X-GL-Proxy-Secret nem X-GL-Client-IP.
 */

const FORWARD_REQUEST_HEADERS = [
  'accept',
  'authorization',
  'content-type',
  'cookie',
  'origin',
  'user-agent',
  'idempotency-key',
  'x-gl-client',
  'x-request-id',
]
const FORWARD_RESPONSE_HEADERS = ['content-type', 'retry-after', 'x-request-id', 'www-authenticate']

const MAX_BODY_BYTES = 64 * 1024
const TIMEOUT_MS = 25_000
const SAFE_PATH = /^[A-Za-z0-9._~\-/]+$/

function problem(res: VercelResponse, status: number, code: string, detail: string) {
  res.setHeader('Content-Type', 'application/problem+json')
  res.setHeader('Cache-Control', 'no-store')
  res.status(status).send(JSON.stringify({ status, code, detail }))
}

function first(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value
  return raw?.split(',')[0]?.trim() || undefined
}

function targetPath(query: VercelRequest['query']): string | null {
  const raw = query.path
  const path = Array.isArray(raw) ? raw.join('/') : (raw ?? '')
  if (!path || !SAFE_PATH.test(path)) return null
  if (path.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')) return null
  return `/api/v1/${path}`
}

function requestBody(req: VercelRequest): string | undefined {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined
  const body: unknown = req.body
  if (body === undefined || body === null || body === '') return undefined
  if (typeof body === 'string') return body
  if (Buffer.isBuffer(body)) return body.toString('utf8')
  return JSON.stringify(body)
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const apiOrigin = process.env.API_ORIGIN?.replace(/\/$/, '')
  const proxySecret = process.env.PROXY_SECRET
  if (!apiOrigin || !proxySecret) {
    return problem(res, 500, 'PROXY_MISCONFIGURED', 'Servidor mal configurado.')
  }

  const path = targetPath(req.query)
  if (!path) return problem(res, 404, 'NOT_FOUND', 'Recurso não encontrado.')

  const body = requestBody(req)
  if (body !== undefined && Buffer.byteLength(body) > MAX_BODY_BYTES) {
    return problem(res, 413, 'PAYLOAD_TOO_LARGE', 'Requisição grande demais.')
  }

  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(req.query)) {
    if (key === 'path') continue
    for (const item of Array.isArray(value) ? value : [value]) if (item !== undefined) params.append(key, item)
  }
  const url = `${apiOrigin}${path}${params.size > 0 ? `?${params}` : ''}`

  const headers = new Headers()
  for (const name of FORWARD_REQUEST_HEADERS) {
    const raw = req.headers[name]
    const value = Array.isArray(raw) ? raw.join(', ') : raw
    if (value) headers.set(name, value)
  }
  headers.set('X-GL-Proxy-Secret', proxySecret)
  const clientIp = first(req.headers['x-vercel-forwarded-for']) ?? first(req.headers['x-real-ip'])
  if (clientIp) headers.set('X-GL-Client-IP', clientIp)

  let upstream: Response
  try {
    upstream = await fetch(url, {
      method: req.method,
      headers,
      body,
      redirect: 'manual', // a API não redireciona; se redirecionar, não seguimos para outro lugar
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    return problem(res, 502, 'UPSTREAM_UNAVAILABLE', 'Serviço temporariamente indisponível. Tente novamente.')
  }

  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name)
    if (value) res.setHeader(name, value)
  }
  const cookies = upstream.headers.getSetCookie()
  if (cookies.length > 0) res.setHeader('Set-Cookie', cookies)
  res.setHeader('Cache-Control', 'no-store') // respostas de autenticação nunca devem ser guardadas em cache

  res.status(upstream.status).send(Buffer.from(await upstream.arrayBuffer()))
}
