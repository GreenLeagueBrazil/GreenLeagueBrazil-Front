import { ApiError, NetworkError } from '../api/errors'
import { formatWait } from './format'

/**
 * Texto para mostrar ao usuário a partir de qualquer erro. As mensagens do servidor já são em português e seguras
 * (nunca incluem o valor rejeitado); aqui só tratamos os casos que pedem uma orientação específica.
 */
export function describeError(error: unknown, fallback = 'Algo deu errado. Tente novamente.'): string {
  if (error instanceof NetworkError) return error.message
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return error.retryAfter
        ? `Muitas tentativas. Tente novamente em ${formatWait(error.retryAfter)}.`
        : 'Muitas tentativas. Aguarde um pouco e tente novamente.'
    }
    if (error.status >= 500) return 'O servidor teve um problema. Tente novamente em instantes.'
    if (error.code === 'CONSENT_VERSION_MISMATCH') {
      return 'Os termos foram atualizados. Recarregue a página para ler e aceitar as versões atuais.'
    }
    return error.message || fallback
  }
  return fallback
}

/** Erros de validação do servidor (400) viram mensagens por campo: { email: '...', password: '...' }. */
export function fieldErrorsOf(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {}
  return Object.fromEntries(error.fieldErrors.map((f) => [f.field, f.message]))
}
