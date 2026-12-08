import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true }, // a API só aceita esta origem (CORS_ALLOWED_ORIGINS)
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    // Os testes nunca carregam o Google Identity Services: sem client id o botão não é renderizado.
    env: { VITE_GOOGLE_CLIENT_ID: '', VITE_API_BASE_URL: 'http://api.test' },
  },
})
