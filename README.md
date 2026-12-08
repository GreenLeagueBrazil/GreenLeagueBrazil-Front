# Green League: front-end

Web app (React 19 + TypeScript + Vite), pensado **mobile-first** (o CSS base é o do celular; telas maiores entram por
`min-width`). A API fica no repositório irmão `GreenleagueBrazil-Back`.

## Rodar

```bash
cp .env.example .env.local   # ajuste se precisar
npm install
npm run dev                  # http://localhost:5173 (a API local em :8080)
```

| Script | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` | typecheck + build de produção em `dist/` |
| `npm test` | testes (Vitest + Testing Library) |
| `npm run typecheck` | só o TypeScript |

## Estrutura

- `src/api/`: cliente HTTP. O access token fica **só em memória**; o refresh token é cookie HttpOnly. A renovação da
  sessão é única por aba (e serializada entre abas), porque o refresh token é de uso único.
- `src/auth/`: contexto de sessão, guardas de rota, login com Google.
- `src/pages/`: telas (login, cadastro, verificação, recuperação de senha, configurações).
- `src/components/`, `src/styles/`: interface e CSS (tokens do protótipo).
- `api/proxy.ts`: função da Vercel que repassa `/api/v1/*` à API (ver abaixo).

## Publicação (Vercel)

Em produção o navegador chama `/api/v1/*` no próprio domínio do front e `api/proxy.ts` repassa ao Render. Detalhes,
variáveis e checklist em `docs/deploy.md` do repositório da API. Resumo das variáveis na Vercel: `API_ORIGIN`,
`PROXY_SECRET` e `VITE_GOOGLE_CLIENT_ID`.
