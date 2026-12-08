import { config } from '../config'

/** Validações de conveniência (resposta rápida ao usuário). O servidor valida tudo de novo. */

export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) && value.trim().length <= 254

const DISPLAY_NAME = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,28}[\p{L}\p{N}]$/u

export function validateDisplayName(value: string): string | null {
  const name = value.trim()
  if (name.length < 3 || name.length > 30) return 'Use de 3 a 30 caracteres.'
  if (!DISPLAY_NAME.test(name) || name.includes('  ')) {
    return 'Use letras, números, espaço, ponto, hífen ou sublinhado.'
  }
  return null
}

export function validateNewPassword(value: string): string | null {
  if (value.length < 10) return 'A senha precisa ter pelo menos 10 caracteres.'
  if (value.length > 128) return 'A senha pode ter no máximo 128 caracteres.'
  return null
}

function toIso(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Último nascimento permitido (hoje menos 18 anos), no formato do <input type="date">. */
export function maxBirthDate(today: Date = new Date()): string {
  return toIso(new Date(today.getFullYear() - config.minAge, today.getMonth(), today.getDate()))
}

export function validateBirthDate(value: string, today: Date = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Informe sua data de nascimento.'
  if (value < '1900-01-01') return 'Data de nascimento inválida.'
  if (value > maxBirthDate(today)) return `É preciso ter pelo menos ${config.minAge} anos para participar.`
  return null
}

/** Tira do nome sugerido pelo Google o que o nosso nome de exibição não aceita. */
export function suggestDisplayName(raw: string | null | undefined): string {
  if (!raw) return ''
  const cleaned = raw
    .replace(/[^\p{L}\p{N} ._-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30)
    .trim()
  return validateDisplayName(cleaned) === null ? cleaned : ''
}
