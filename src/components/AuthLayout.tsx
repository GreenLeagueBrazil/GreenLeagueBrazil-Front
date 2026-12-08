import type { ReactNode } from 'react'

interface AuthLayoutProps {
  title: string
  lead?: ReactNode
  children: ReactNode
  footer?: ReactNode
}

/** Moldura das telas de acesso: painel de marca à esquerda (some no celular) e o formulário à direita. */
export function AuthLayout({ title, lead, children, footer }: AuthLayoutProps) {
  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <div className="auth-brand">
          <div className="brandmark">GL</div>
          <div>
            <div className="brandname">green league</div>
            <div className="brandtag">futebol + estratégia</div>
          </div>
        </div>
        <div className="auth-pitch">
          <div className="eyebrow">Brasileirão · Prognósticos</div>
          <h2>
            O futebol é o jogo.
            <br />
            <span>A estratégia é sua.</span>
          </h2>
          <p>Analise os confrontos, escolha seus prognósticos e construa seu caminho no ranking da Green League.</p>
          <ul className="auth-points">
            <li>1.000 fichas virtuais a cada rodada</li>
            <li>Estatísticas dos clubes para embasar sua análise</li>
            <li>Ranking da rodada e do campeonato</li>
          </ul>
        </div>
        <p className="auth-legal">Fichas virtuais, sem valor monetário. Plataforma para maiores de 18 anos.</p>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <div className="brandmark">GL</div>
            <span>green league</span>
          </div>
          <h1>{title}</h1>
          {lead && <p className="lead">{lead}</p>}
          {children}
          {footer && <div className="auth-alt">{footer}</div>}
        </div>
      </main>
    </div>
  )
}
