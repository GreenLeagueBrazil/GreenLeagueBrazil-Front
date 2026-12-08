import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

/** Provisória: a visão geral da rodada (palpites, ranking) entra nas próximas etapas. */
export function HomePage() {
  const { user } = useAuth()
  const firstName = user?.displayName.split(' ')[0] ?? ''
  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <h2>
            Olá, {firstName}.<br />
            <span>Bem-vindo à Green League.</span>
          </h2>
          <p>
            Sua conta está pronta. As rodadas, os palpites e a classificação chegam nas próximas etapas. Enquanto isso,
            você já pode revisar a segurança da sua conta.
          </p>
          <div style={{ marginTop: 20 }}>
            <Link className="button lime" to="/configuracoes">
              Abrir configurações
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
