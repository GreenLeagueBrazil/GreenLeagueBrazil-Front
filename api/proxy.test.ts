// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import handler from './proxy'

interface Captured {
  status: number
  headers: Record<string, unknown>
  body: unknown
}

function fakeRes() {
  const out: Captured = { status: 0, headers: {}, body: undefined }
  const res = {
    setHeader(name: string, value: unknown) {
      out.headers[name.toLowerCase()] = value
      return res
    },
    status(code: number) {
      out.status = code
      return res
    },
    send(body: unknown) {
      out.body = body
      return res
    },
  }
  return { res: res as unknown as VercelResponse, out }
}

function fakeReq(init: Partial<VercelRequest> & { query: VercelRequest['query'] }) {
  return { method: 'POST', headers: {}, body: undefined, ...init } as unknown as VercelRequest
}

describe('proxy da API', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    process.env.API_ORIGIN = 'https://api.example.com/'
    process.env.PROXY_SECRET = 'segredo-compartilhado'
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.API_ORIGIN
    delete process.env.PROXY_SECRET
  })

  it('repassa a chamada com o segredo e o IP real, e nunca deixa o cliente injetá-los', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } }),
    )
    const { res, out } = fakeRes()

    await handler(
      fakeReq({
        query: { path: 'auth/login' },
        body: { email: 'a@b.com' },
        headers: {
          'content-type': 'application/json',
          'x-vercel-forwarded-for': '203.0.113.9',
          'x-forwarded-for': '6.6.6.6',
          // tentativas de forjar: não podem chegar à API
          'x-gl-proxy-secret': 'forjado',
          'x-gl-client-ip': '1.1.1.1',
          'x-outro': 'nao-listado',
        },
      }),
      res,
    )

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const sent = init.headers as Headers
    expect(url).toBe('https://api.example.com/api/v1/auth/login')
    expect(sent.get('X-GL-Proxy-Secret')).toBe('segredo-compartilhado')
    expect(sent.get('X-GL-Client-IP')).toBe('203.0.113.9')
    expect(sent.get('x-outro')).toBeNull()
    expect(sent.get('x-forwarded-for')).toBeNull()
    expect(init.body).toBe('{"email":"a@b.com"}')
    expect(init.redirect).toBe('manual')
    expect(out.status).toBe(200)
    expect(out.headers['cache-control']).toBe('no-store')
  })

  it('devolve todos os Set-Cookie e o Retry-After da API', async () => {
    const upstream = new Response('{}', { status: 429, headers: { 'retry-after': '30' } })
    upstream.headers.append('set-cookie', 'gl_refresh=abc; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Strict')
    upstream.headers.append('set-cookie', 'outro=1; Path=/')
    fetchMock.mockResolvedValue(upstream)
    const { res, out } = fakeRes()

    await handler(fakeReq({ query: { path: 'auth/refresh' } }), res)

    expect(out.status).toBe(429)
    expect(out.headers['retry-after']).toBe('30')
    expect(out.headers['set-cookie']).toHaveLength(2)
  })

  it('mantém a query string (menos o parâmetro interno path)', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    const { res } = fakeRes()
    await handler(fakeReq({ method: 'GET', query: { path: 'me/sessions', page: '2' } }), res)
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api.example.com/api/v1/me/sessions?page=2')
  })

  it.each(['../actuator/health', 'a/../../x', 'a//b', 'a/./b', 'a b', 'a%2e%2e/b', 'http://evil.com', ''])(
    'recusa caminho suspeito: %j',
    async (path) => {
      const { res, out } = fakeRes()
      await handler(fakeReq({ query: { path } }), res)
      expect(out.status).toBe(404)
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )

  it('recusa corpo grande demais', async () => {
    const { res, out } = fakeRes()
    await handler(fakeReq({ query: { path: 'auth/login' }, body: 'x'.repeat(70 * 1024) }), res)
    expect(out.status).toBe(413)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('API fora do ar vira 502 em formato de erro da API', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    const { res, out } = fakeRes()
    await handler(fakeReq({ query: { path: 'auth/login' } }), res)
    expect(out.status).toBe(502)
    expect(JSON.parse(out.body as string).code).toBe('UPSTREAM_UNAVAILABLE')
  })

  it('sem API_ORIGIN ou PROXY_SECRET não repassa nada', async () => {
    delete process.env.PROXY_SECRET
    const { res, out } = fakeRes()
    await handler(fakeReq({ query: { path: 'auth/login' } }), res)
    expect(out.status).toBe(500)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
