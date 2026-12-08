export interface FieldError {
  field: string
  message: string
}

/** Erro devolvido pela API (RFC 7807): `code` é estável e pode ser usado em lógica; `message` já vem em português. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string
  readonly fieldErrors: FieldError[]
  /** Segundos até poder tentar de novo (429). */
  readonly retryAfter?: number

  constructor(init: {
    status: number
    code: string
    message: string
    requestId?: string
    fieldErrors?: FieldError[]
    retryAfter?: number
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.status = init.status
    this.code = init.code
    this.requestId = init.requestId
    this.fieldErrors = init.fieldErrors ?? []
    this.retryAfter = init.retryAfter
  }
}

/** Falha de rede (servidor fora do ar, sem internet). Nunca deve deslogar a pessoa. */
export class NetworkError extends Error {
  constructor() {
    super('Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.')
    this.name = 'NetworkError'
  }
}
