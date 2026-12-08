import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { __resetHttpForTests } from '../api/http'
import { AuthProvider } from '../auth/AuthContext'
import { ToastProvider } from '../components/Toast'
import { json, mockApi, noContent, problem, tokens } from '../test/mockApi'

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.pathname + location.search}</output>
}

type Entry = string | { pathname: string; state?: unknown }

function renderApp(...entries: Entry[]) {
  return render(
    <MemoryRouter initialEntries={entries as never[]}>
      <ToastProvider>
        <AuthProvider>
          <App />
          <LocationProbe />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  __resetHttpForTests()
  vi.unstubAllGlobals()
})

const heading = (name: string) => screen.findByRole('heading', { name })

describe('login', () => {
  it('quem não tem sessão é levado ao login', async () => {
    mockApi()
    renderApp('/configuracoes')
    expect(await heading('Entrar')).toBeInTheDocument()
  })

  it('restaura a sessão ao recarregar (cookie de refresh) sem pedir login', async () => {
    mockApi({ 'POST /api/v1/auth/refresh': () => json(200, tokens('novo', 'Beltrano Silva')) })
    renderApp('/')
    expect(await screen.findByText(/Olá, Beltrano/)).toBeInTheDocument()
  })

  it('credenciais erradas mostram o erro do servidor, limpam a senha e liberam novo envio', async () => {
    const user = userEvent.setup()
    const api = mockApi({
      'POST /api/v1/auth/login': () => problem(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.'),
    })
    renderApp('/entrar')
    await heading('Entrar')

    await user.type(screen.getByLabelText('E-mail'), 'fulano@example.com')
    await user.type(screen.getByLabelText('Senha'), 'senha-errada-123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('E-mail ou senha inválidos.')).toBeInTheDocument()
    expect(screen.getByLabelText('Senha')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
    expect(api.called('POST /api/v1/auth/login')[0]?.body).toEqual({ email: 'fulano@example.com', password: 'senha-errada-123' })
    expect(api.called('POST /api/v1/auth/refresh')).toHaveLength(1) // só a restauração inicial: senha errada não é "sessão expirada"
  })

  it('login correto leva ao início', async () => {
    const user = userEvent.setup()
    mockApi({ 'POST /api/v1/auth/login': () => json(200, tokens('a1', 'Fulano de Tal')) })
    renderApp('/entrar')
    await heading('Entrar')

    await user.type(screen.getByLabelText('E-mail'), 'fulano@example.com')
    await user.type(screen.getByLabelText('Senha'), 'cavalo-bateria-grampo-42')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText(/Olá, Fulano/)).toBeInTheDocument()
  })

  it('e-mail não verificado oferece o caminho para inserir o código', async () => {
    const user = userEvent.setup()
    mockApi({ 'POST /api/v1/auth/login': () => problem(403, 'EMAIL_NOT_VERIFIED', 'Confirme seu e-mail para entrar.') })
    renderApp('/entrar')
    await heading('Entrar')
    await user.type(screen.getByLabelText('E-mail'), 'fulano@example.com')
    await user.type(screen.getByLabelText('Senha'), 'cavalo-bateria-grampo-42')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('link', { name: 'Inserir código de verificação' })).toBeInTheDocument()
  })

  it('excesso de tentativas (429) diz quanto esperar', async () => {
    const user = userEvent.setup()
    mockApi({
      'POST /api/v1/auth/login': () => json(429, { status: 429, code: 'RATE_LIMITED', detail: 'x' }, { 'Retry-After': '120' }),
    })
    renderApp('/entrar')
    await heading('Entrar')
    await user.type(screen.getByLabelText('E-mail'), 'fulano@example.com')
    await user.type(screen.getByLabelText('Senha'), 'qualquer-senha-1')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText(/Tente novamente em 2 minutos/)).toBeInTheDocument()
  })

  it('valida o e-mail antes de chamar o servidor', async () => {
    const user = userEvent.setup()
    const api = mockApi()
    renderApp('/entrar')
    await heading('Entrar')
    await user.type(screen.getByLabelText('E-mail'), 'isso-nao-e-email')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Informe um e-mail válido.')).toBeInTheDocument()
    expect(api.called('POST /api/v1/auth/login')).toHaveLength(0)
  })

  it('sem client id do Google o botão do Google não aparece', async () => {
    mockApi()
    renderApp('/entrar')
    await heading('Entrar')
    expect(screen.queryByText('ou')).not.toBeInTheDocument()
  })
})

describe('cadastro', () => {
  it('senha curta e menor de idade são barrados no cliente, sem chamar a API', async () => {
    const user = userEvent.setup()
    const api = mockApi()
    renderApp('/cadastro')
    await heading('Criar conta')

    await user.type(screen.getByLabelText('E-mail'), 'novo@example.com')
    await user.type(screen.getByLabelText('Nome de exibição'), 'Novato')
    await user.type(screen.getByLabelText('Senha'), 'curta')
    await user.type(screen.getByLabelText('Data de nascimento'), '2015-01-01')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByText('A senha precisa ter pelo menos 10 caracteres.')).toBeInTheDocument()
    expect(screen.getByText(/pelo menos 18 anos/)).toBeInTheDocument()
    expect(screen.getByText('Para criar a conta, aceite os termos.')).toBeInTheDocument()
    expect(api.called('POST /api/v1/auth/register')).toHaveLength(0)
  })

  it('cadastro válido envia as versões dos documentos e leva à verificação do e-mail', async () => {
    const user = userEvent.setup()
    const api = mockApi({ 'POST /api/v1/auth/register': () => json(202, { message: 'ok' }) })
    renderApp('/cadastro')
    await heading('Criar conta')

    await user.type(screen.getByLabelText('E-mail'), 'novo@example.com')
    await user.type(screen.getByLabelText('Nome de exibição'), 'Novato')
    await user.type(screen.getByLabelText('Senha'), 'cavalo-bateria-grampo-42')
    await user.type(screen.getByLabelText('Data de nascimento'), '1995-05-20')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await heading('Confirme seu e-mail')).toBeInTheDocument()
    expect(api.called('POST /api/v1/auth/register')[0]?.body).toMatchObject({
      email: 'novo@example.com',
      displayName: 'Novato',
      birthDate: '1995-05-20',
      termsVersion: '2026-01',
      privacyVersion: '2026-01',
      rulesVersion: '2026-01',
    })
  })

  it('nome de exibição já usado aparece no campo certo', async () => {
    const user = userEvent.setup()
    mockApi({
      'POST /api/v1/auth/register': () => problem(409, 'DISPLAY_NAME_TAKEN', 'Esse nome de exibição já está em uso.'),
    })
    renderApp('/cadastro')
    await heading('Criar conta')
    await user.type(screen.getByLabelText('E-mail'), 'novo@example.com')
    await user.type(screen.getByLabelText('Nome de exibição'), 'Repetido')
    await user.type(screen.getByLabelText('Senha'), 'cavalo-bateria-grampo-42')
    await user.type(screen.getByLabelText('Data de nascimento'), '1995-05-20')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByText('Esse nome de exibição já está em uso.')).toBeInTheDocument()
  })
})

describe('verificação e recuperação de senha', () => {
  it('código correto leva ao login com aviso de sucesso', async () => {
    const user = userEvent.setup()
    const api = mockApi({ 'POST /api/v1/auth/verify-email': () => noContent() })
    renderApp({ pathname: '/verificar-email', state: { email: 'novo@example.com' } })
    await heading('Confirme seu e-mail')

    await user.type(screen.getByLabelText('Código de verificação'), '123456')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(await screen.findByText('E-mail confirmado! Agora é só entrar.')).toBeInTheDocument()
    expect(screen.getByLabelText('E-mail')).toHaveValue('novo@example.com')
    expect(api.called('POST /api/v1/auth/verify-email')[0]?.body).toEqual({ email: 'novo@example.com', code: '123456' })
  })

  it('"esqueci a senha" responde sempre igual, exista a conta ou não', async () => {
    const user = userEvent.setup()
    mockApi({ 'POST /api/v1/auth/password/forgot': () => json(202, { message: 'ok' }) })
    renderApp('/esqueci-senha')
    await heading('Esqueci minha senha')
    await user.type(screen.getByLabelText('E-mail'), 'qualquer@example.com')
    await user.click(screen.getByRole('button', { name: 'Enviar link' }))
    expect(await screen.findByText(/Se existir uma conta com/)).toBeInTheDocument()
  })

  it('redefinição usa o token do link e tira o token da barra de endereço', async () => {
    const user = userEvent.setup()
    const api = mockApi({ 'POST /api/v1/auth/password/reset': () => noContent() })
    renderApp('/redefinir-senha?token=abc123')
    await heading('Criar nova senha')
    // O token sai da barra de endereço assim que a tela abre (histórico, Referer), mas continua em memória.
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/redefinir-senha$/))

    await user.type(screen.getByLabelText('Nova senha'), 'uma-senha-nova-bem-longa-77')
    await user.type(screen.getByLabelText('Repita a nova senha'), 'uma-senha-nova-bem-longa-77')
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }))

    expect(await screen.findByText(/Senha redefinida/)).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/entrar')
    expect(api.called('POST /api/v1/auth/password/reset')[0]?.body).toEqual({
      token: 'abc123',
      newPassword: 'uma-senha-nova-bem-longa-77',
    })
  })

  it('senhas diferentes não chamam o servidor; link inválido oferece pedir outro', async () => {
    const user = userEvent.setup()
    const api = mockApi({ 'POST /api/v1/auth/password/reset': () => problem(400, 'INVALID_TOKEN', 'Link inválido ou expirado.') })
    renderApp('/redefinir-senha?token=velho')
    await heading('Criar nova senha')

    await user.type(screen.getByLabelText('Nova senha'), 'uma-senha-nova-bem-longa-77')
    await user.type(screen.getByLabelText('Repita a nova senha'), 'outra-coisa-bem-longa-88')
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(await screen.findByText('As senhas não são iguais.')).toBeInTheDocument()
    expect(api.called('POST /api/v1/auth/password/reset')).toHaveLength(0)

    await user.clear(screen.getByLabelText('Repita a nova senha'))
    await user.type(screen.getByLabelText('Repita a nova senha'), 'uma-senha-nova-bem-longa-77')
    await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(await heading('Link inválido')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedir um novo link' })).toBeInTheDocument()
  })

  it('abrir a redefinição sem token mostra link inválido', async () => {
    mockApi()
    renderApp('/redefinir-senha')
    expect(await heading('Link inválido')).toBeInTheDocument()
  })
})

describe('cadastro pelo Google', () => {
  it('sem identidade verificada em memória, volta ao login com aviso', async () => {
    mockApi()
    renderApp('/concluir-cadastro')
    expect(await screen.findByText(/cadastro com o Google expirou/)).toBeInTheDocument()
  })
})

describe('configurações', () => {
  const me = (over: Record<string, unknown> = {}) => ({
    id: 'u1',
    email: 'fulano@example.com',
    displayName: 'Fulano de Tal',
    roles: ['PARTICIPANT'],
    emailVerified: true,
    createdAt: '2026-01-15T12:00:00Z',
    hasPassword: true,
    linkedProviders: [],
    ...over,
  })
  const session = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    createdAt: '2026-12-01T10:00:00Z',
    lastUsedAt: '2026-12-06T10:00:00Z',
    ip: '203.0.113.7',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36',
    current: false,
    ...over,
  })
  const authed = { 'POST /api/v1/auth/refresh': () => json(200, tokens('a1')) }

  it('mostra o perfil e marca o dispositivo atual', async () => {
    mockApi({
      ...authed,
      'GET /api/v1/me': () => json(200, me()),
      'GET /api/v1/me/sessions': () =>
        json(200, [session('s2'), session('s1', { current: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1' })]),
    })
    renderApp('/configuracoes')

    expect(await screen.findByRole('heading', { name: 'Fulano de Tal' })).toBeInTheDocument()
    expect(screen.getAllByText('fulano@example.com').length).toBeGreaterThan(0)
    expect(screen.getByText('✓ verificado')).toBeInTheDocument()
    expect(await screen.findByText('Este dispositivo')).toBeInTheDocument()
    expect(screen.getByText('Safari em iOS')).toBeInTheDocument()
    expect(screen.getByText('Chrome em Windows')).toBeInTheDocument()
  })

  it('encerra uma sessão de outro dispositivo (e não oferece encerrar a atual)', async () => {
    const user = userEvent.setup()
    const api = mockApi({
      ...authed,
      'GET /api/v1/me': () => json(200, me()),
      'GET /api/v1/me/sessions': () => json(200, [session('atual', { current: true }), session('outra')]),
      'DELETE /api/v1/me/sessions/outra': () => noContent(),
    })
    renderApp('/configuracoes')
    await screen.findByText('Este dispositivo')

    const buttons = screen.getAllByRole('button', { name: 'Encerrar' })
    expect(buttons).toHaveLength(1)
    await user.click(buttons[0]!)

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Encerrar' })).not.toBeInTheDocument())
    expect(api.called('DELETE /api/v1/me/sessions/outra')).toHaveLength(1)
    expect(await screen.findByText('Sessão encerrada')).toBeInTheDocument()
  })

  it('"sair de todos os dispositivos" pede confirmação, chama o servidor e leva ao login', async () => {
    const user = userEvent.setup()
    const api = mockApi({
      ...authed,
      'GET /api/v1/me': () => json(200, me()),
      'GET /api/v1/me/sessions': () => json(200, [session('atual', { current: true })]),
      'POST /api/v1/auth/logout-all': () => noContent(),
    })
    renderApp('/configuracoes')
    await screen.findByText('Este dispositivo')

    await user.click(screen.getByRole('button', { name: 'Sair de todos os dispositivos' }))
    const dialog = await screen.findByRole('dialog')
    expect(api.called('POST /api/v1/auth/logout-all')).toHaveLength(0) // ainda não: só depois de confirmar
    await user.click(within(dialog).getByRole('button', { name: 'Sair de tudo' }))

    expect(await heading('Entrar')).toBeInTheDocument()
    expect(api.called('POST /api/v1/auth/logout-all')).toHaveLength(1)
  })

  it('conta só-Google: sem senha, não dá para desvincular e oferece criar senha', async () => {
    mockApi({
      ...authed,
      'GET /api/v1/me': () => json(200, me({ hasPassword: false, linkedProviders: ['GOOGLE'] })),
      'GET /api/v1/me/sessions': () => json(200, []),
    })
    renderApp('/configuracoes')

    expect(await screen.findByText('✓ conectado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Desvincular' })).toBeDisabled()
    expect(screen.getByText(/Crie uma senha antes de desvincular/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Criar senha por e-mail' })).toBeInTheDocument()
  })

  it('desvincular o Google exige a senha e mostra erro de senha incorreta', async () => {
    const user = userEvent.setup()
    const api = mockApi({
      ...authed,
      'GET /api/v1/me': () => json(200, me({ linkedProviders: ['GOOGLE'] })),
      'GET /api/v1/me/sessions': () => json(200, []),
      'POST /api/v1/me/identities/google/unlink': (req) =>
        req.body?.password === 'senha-certa-123456'
          ? noContent()
          : problem(403, 'INVALID_PASSWORD', 'Senha incorreta.'),
    })
    renderApp('/configuracoes')
    await user.click(await screen.findByRole('button', { name: 'Desvincular' }))

    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Confirme sua senha'), 'errada')
    await user.click(within(dialog).getByRole('button', { name: 'Desvincular' }))
    expect(await within(dialog).findByText('Senha incorreta.')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Confirme sua senha'))
    await user.type(within(dialog).getByLabelText('Confirme sua senha'), 'senha-certa-123456')
    await user.click(within(dialog).getByRole('button', { name: 'Desvincular' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.called('POST /api/v1/me/identities/google/unlink')).toHaveLength(2)
  })

  it('sem Google configurado e sem vínculo, a linha do Google não aparece', async () => {
    mockApi({
      ...authed,
      'GET /api/v1/me': () => json(200, me()),
      'GET /api/v1/me/sessions': () => json(200, []),
    })
    renderApp('/configuracoes')
    await screen.findByRole('heading', { name: 'Fulano de Tal' })
    expect(screen.queryByText('Vincular conta Google')).not.toBeInTheDocument()
  })

  it('redefinir senha avisa que todos os dispositivos serão desconectados antes de enviar', async () => {
    const user = userEvent.setup()
    const api = mockApi({
      ...authed,
      'GET /api/v1/me': () => json(200, me()),
      'GET /api/v1/me/sessions': () => json(200, []),
      'POST /api/v1/auth/password/forgot': () => json(202, { message: 'ok' }),
    })
    renderApp('/configuracoes')
    await user.click(await screen.findByRole('button', { name: 'Redefinir por e-mail' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/todos os dispositivos serão desconectados/)).toBeInTheDocument()
    expect(api.called('POST /api/v1/auth/password/forgot')).toHaveLength(0)

    await user.click(within(dialog).getByRole('button', { name: 'Enviar link' }))
    expect(await screen.findByText('Link enviado')).toBeInTheDocument()
    expect(api.called('POST /api/v1/auth/password/forgot')[0]?.body).toEqual({ email: 'fulano@example.com' })
  })

  it('falha ao carregar os dados oferece tentar de novo', async () => {
    const user = userEvent.setup()
    let attempts = 0
    mockApi({
      ...authed,
      'GET /api/v1/me': () => (++attempts === 1 ? problem(500, 'INTERNAL_ERROR', 'Erro interno.') : json(200, me())),
      'GET /api/v1/me/sessions': () => json(200, []),
    })
    renderApp('/configuracoes')
    await screen.findByText(/O servidor teve um problema/)
    await user.click(screen.getAllByRole('button', { name: 'Tentar de novo' })[0]!)
    expect(await screen.findByRole('heading', { name: 'Fulano de Tal' })).toBeInTheDocument()
  })
})
