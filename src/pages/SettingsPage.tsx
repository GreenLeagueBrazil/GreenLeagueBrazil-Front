import { useCallback, useEffect, useState } from 'react'
import { authApi } from '../api/endpoints'
import { meApi } from '../api/endpoints'
import type { Me, SessionInfo } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import { Alert, Button } from '../components/ui'
import { config } from '../config'
import { formatDate, formatRelative, initials } from '../lib/format'
import { describeError } from '../lib/messages'
import { describeDevice } from '../lib/userAgent'
import { LinkGoogleModal, UnlinkGoogleModal } from './settings/GoogleConnection'

export function SettingsPage() {
  const [me, setMe] = useState<Me | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      setMe(await meApi.get())
    } catch (e) {
      setLoadError(describeError(e, 'Não foi possível carregar seus dados.'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <div className="pagehead">
        <div className="eyebrow">Sua conta</div>
        <h1>Configurações</h1>
        <p>Veja os dados da sua conta, como você entra e onde está conectado.</p>
      </div>

      {loadError && (
        <Alert kind="error">
          {loadError}{' '}
          <Button variant="ghost" small onClick={() => void load()}>
            Tentar de novo
          </Button>
        </Alert>
      )}

      {me ? (
        <>
          <ProfileCard me={me} />
          <SecurityCard me={me} onChanged={() => void load()} />
        </>
      ) : (
        !loadError && (
          <div className="card" aria-busy="true">
            <div className="skeleton" style={{ width: '40%' }} />
            <div className="skeleton" />
            <div className="skeleton" style={{ width: '70%' }} />
          </div>
        )
      )}
      <SessionsCard />
    </>
  )
}

function ProfileCard({ me }: { me: Me }) {
  return (
    <section className="card" aria-labelledby="profile-title">
      <div className="profile-top">
        <div className="avatar" aria-hidden="true">
          {initials(me.displayName)}
        </div>
        <div>
          <h2 id="profile-title">{me.displayName}</h2>
          <p>{me.email}</p>
        </div>
      </div>
      <div className="rows">
        <div className="row">
          <div className="row-main">
            <div className="label">Nome de exibição</div>
            <div className="sub">É o nome que aparece nos rankings.</div>
          </div>
          <div className="value">{me.displayName}</div>
        </div>
        <div className="row">
          <div className="row-main">
            <div className="label">E-mail</div>
            <div className="sub">Usado para entrar e receber avisos de segurança.</div>
          </div>
          <div className="value">
            {me.email} {me.emailVerified && <span className="pill">✓ verificado</span>}
          </div>
        </div>
        <div className="row">
          <div className="row-main">
            <div className="label">Membro desde</div>
          </div>
          <div className="value">{formatDate(me.createdAt)}</div>
        </div>
      </div>
    </section>
  )
}

function SecurityCard({ me, onChanged }: { me: Me; onChanged: () => void }) {
  const { notify } = useToast()
  const [dialog, setDialog] = useState<'reset' | 'link' | 'unlink' | null>(null)
  const [sending, setSending] = useState(false)
  const googleLinked = me.linkedProviders.includes('GOOGLE')
  const showGoogle = googleLinked || Boolean(config.googleClientId)

  async function sendResetLink() {
    setSending(true)
    try {
      await authApi.forgotPassword(me.email)
      setDialog(null)
      notify('Link enviado', `Confira a caixa de entrada de ${me.email}.`)
    } catch (e) {
      notify('Não foi possível enviar o link', describeError(e), 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="card" aria-labelledby="security-title">
      <div className="card-head">
        <div>
          <h2 id="security-title">Como você entra</h2>
          <p>Mantenha pelo menos uma forma de acesso sempre disponível.</p>
        </div>
      </div>
      <div className="rows">
        <div className="row">
          <div className="row-main">
            <div className="label">Senha</div>
            <div className="sub">
              {me.hasPassword
                ? 'Você entra com e-mail e senha.'
                : 'Sua conta usa o Google. Crie uma senha para também poder entrar com e-mail.'}
            </div>
          </div>
          <Button variant="soft" small onClick={() => setDialog('reset')}>
            {me.hasPassword ? 'Redefinir por e-mail' : 'Criar senha por e-mail'}
          </Button>
        </div>

        {showGoogle && (
          <div className="row">
            <div className="row-main">
              <div className="label">
                Google {googleLinked && <span className="pill">✓ conectado</span>}
              </div>
              <div className="sub">
                {googleLinked
                  ? me.hasPassword
                    ? 'Você pode entrar com sua conta Google.'
                    : 'Crie uma senha antes de desvincular, para não ficar sem forma de entrar.'
                  : 'Vincule para entrar com um toque. Pedimos sua senha por segurança.'}
              </div>
            </div>
            {googleLinked ? (
              <Button variant="danger" small disabled={!me.hasPassword} onClick={() => setDialog('unlink')}>
                Desvincular
              </Button>
            ) : (
              <Button variant="soft" small onClick={() => setDialog('link')}>
                Vincular conta Google
              </Button>
            )}
          </div>
        )}
      </div>

      {dialog === 'reset' && (
        <Modal
          title={me.hasPassword ? 'Redefinir senha' : 'Criar senha'}
          subtitle={`Enviaremos um link para ${me.email}.`}
          onClose={() => setDialog(null)}
          busy={sending}
          footer={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)} disabled={sending}>
                Cancelar
              </Button>
              <Button loading={sending} onClick={() => void sendResetLink()}>
                Enviar link
              </Button>
            </>
          }
        >
          <Alert kind="warning">
            Ao concluir, <strong>todos os dispositivos serão desconectados</strong>, inclusive este. O link vale por 30
            minutos.
          </Alert>
        </Modal>
      )}
      {dialog === 'link' && (
        <LinkGoogleModal
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null)
            onChanged()
          }}
        />
      )}
      {dialog === 'unlink' && (
        <UnlinkGoogleModal
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null)
            onChanged()
          }}
        />
      )}
    </section>
  )
}

function SessionsCard() {
  const { signOutEverywhere } = useAuth()
  const { notify } = useToast()
  const [sessions, setSessions] = useState<SessionInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [revoking, setRevoking] = useState<string | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)
  const [leaving, setLeaving] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const list = await meApi.sessions()
      setSessions([...list].sort((a, b) => Number(b.current) - Number(a.current) || b.lastUsedAt.localeCompare(a.lastUsedAt)))
    } catch (e) {
      setError(describeError(e, 'Não foi possível carregar suas sessões.'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function revoke(id: string) {
    setRevoking(id)
    try {
      await meApi.revokeSession(id)
      setSessions((current) => current?.filter((s) => s.id !== id) ?? null)
      notify('Sessão encerrada', 'Aquele dispositivo precisará entrar novamente.')
    } catch (e) {
      notify('Não foi possível encerrar a sessão', describeError(e), 'error')
    } finally {
      setRevoking(null)
    }
  }

  async function leaveEverywhere() {
    setLeaving(true)
    try {
      await signOutEverywhere() // o guard de rota leva ao login
    } catch (e) {
      setLeaving(false)
      setConfirmAll(false)
      notify('Não foi possível sair de todos os dispositivos', describeError(e), 'error')
    }
  }

  return (
    <section className="card" aria-labelledby="sessions-title">
      <div className="card-head">
        <div>
          <h2 id="sessions-title">Dispositivos conectados</h2>
          <p>Sessões ativas na sua conta. Se não reconhecer alguma, encerre-a e redefina sua senha.</p>
        </div>
        <Button variant="danger" small onClick={() => setConfirmAll(true)} disabled={!sessions}>
          Sair de todos os dispositivos
        </Button>
      </div>

      {error && (
        <Alert kind="error">
          {error}{' '}
          <Button variant="ghost" small onClick={() => void load()}>
            Tentar de novo
          </Button>
        </Alert>
      )}
      {!sessions && !error && (
        <div aria-busy="true">
          <div className="skeleton" />
          <div className="skeleton" style={{ width: '60%' }} />
        </div>
      )}
      {sessions?.map((session) => {
        const device = describeDevice(session.userAgent)
        return (
          <div className="session" key={session.id}>
            <div className="session-icon" aria-hidden="true">
              {device.kind === 'mobile' ? '📱' : '💻'}
            </div>
            <div className="session-info">
              <strong>
                {device.label} {session.current && <span className="pill">Este dispositivo</span>}
              </strong>
              <span>
                {session.ip ? `IP ${session.ip} · ` : ''}
                último uso {formatRelative(session.lastUsedAt)}
              </span>
            </div>
            {!session.current && (
              <Button variant="ghost" small loading={revoking === session.id} onClick={() => void revoke(session.id)}>
                Encerrar
              </Button>
            )}
          </div>
        )
      })}
      {sessions?.length === 0 && <p className="sub">Nenhuma sessão ativa.</p>}

      {confirmAll && (
        <Modal
          title="Sair de todos os dispositivos?"
          subtitle="Todas as sessões serão encerradas, inclusive esta. Você precisará entrar novamente."
          onClose={() => setConfirmAll(false)}
          busy={leaving}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmAll(false)} disabled={leaving}>
                Cancelar
              </Button>
              <Button variant="danger" loading={leaving} onClick={() => void leaveEverywhere()}>
                Sair de tudo
              </Button>
            </>
          }
        >
          <span />
        </Modal>
      )}
    </section>
  )
}
