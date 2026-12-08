import { describe, expect, it } from 'vitest'
import { formatCpf, isValidCpf } from './cpf'
import { formatRelative, formatWait, initials } from './format'
import { describeDevice } from './userAgent'
import { maxBirthDate, suggestDisplayName, validateBirthDate, validateDisplayName, validateNewPassword } from './validation'

describe('cpf', () => {
  it('valida com e sem máscara e recusa inválidos', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true)
    expect(isValidCpf('52998224725')).toBe(true)
    for (const bad of ['', '123', '52998224726', '00000000000', '11111111111', '529982247250', 'abc'])
      expect(isValidCpf(bad)).toBe(false)
  })

  it('formata a digitação parcial', () => {
    expect(formatCpf('5')).toBe('5')
    expect(formatCpf('5299')).toBe('529.9')
    expect(formatCpf('529982')).toBe('529.982')
    expect(formatCpf('5299822')).toBe('529.982.2')
    expect(formatCpf('52998224725999')).toBe('529.982.247-25')
    expect(formatCpf('529.982.247-25')).toBe('529.982.247-25')
  })
})

describe('validation', () => {
  it('nome de exibição segue a regra do servidor', () => {
    expect(validateDisplayName('Ana')).toBeNull()
    expect(validateDisplayName('José da Silva_9')).toBeNull()
    expect(validateDisplayName('ab')).not.toBeNull()
    expect(validateDisplayName('a!b')).not.toBeNull()
    expect(validateDisplayName('dois  espacos')).not.toBeNull()
    expect(validateDisplayName('x'.repeat(31))).not.toBeNull()
  })

  it('senha exige pelo menos 10 caracteres', () => {
    expect(validateNewPassword('curta')).not.toBeNull()
    expect(validateNewPassword('uma frase bem longa')).toBeNull()
    expect(validateNewPassword('x'.repeat(129))).not.toBeNull()
  })

  it('maioridade: 18 anos completos', () => {
    const today = new Date(2026, 11, 6) // 6/dez/2026
    expect(maxBirthDate(today)).toBe('2008-12-06')
    expect(validateBirthDate('2008-12-06', today)).toBeNull() // completa 18 hoje
    expect(validateBirthDate('2008-12-07', today)).not.toBeNull() // falta 1 dia
    expect(validateBirthDate('1899-01-01', today)).not.toBeNull()
    expect(validateBirthDate('', today)).not.toBeNull()
  })

  it('sugestão do Google é limpa ou descartada', () => {
    expect(suggestDisplayName('Fulano de Tal')).toBe('Fulano de Tal')
    expect(suggestDisplayName('Fulano 🎉 de   Tal')).toBe('Fulano de Tal')
    expect(suggestDisplayName('🎉')).toBe('')
    expect(suggestDisplayName(null)).toBe('')
    expect(suggestDisplayName('A'.repeat(50)).length).toBeLessThanOrEqual(30)
  })
})

describe('userAgent', () => {
  it('reconhece navegador e sistema', () => {
    expect(
      describeDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'),
    ).toEqual({ label: 'Chrome em Windows', kind: 'desktop' })
    expect(
      describeDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36 Edg/130.0'),
    ).toEqual({ label: 'Edge em Windows', kind: 'desktop' })
    expect(
      describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'),
    ).toEqual({ label: 'Safari em iOS', kind: 'mobile' })
    expect(describeDevice('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36')).toEqual({
      label: 'Chrome em Android',
      kind: 'mobile',
    })
    expect(describeDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Gecko/20100101 Firefox/131.0')).toEqual({
      label: 'Firefox em macOS',
      kind: 'desktop',
    })
  })

  it('desconhecido não quebra', () => {
    expect(describeDevice(null)).toEqual({ label: 'Dispositivo desconhecido', kind: 'unknown' })
    expect(describeDevice('curl/8.0').kind).toBe('unknown')
  })
})

describe('format', () => {
  const now = new Date('2026-12-06T12:00:00Z').getTime()
  it('tempo relativo e espera', () => {
    expect(formatRelative('2026-12-06T11:59:40Z', now)).toBe('agora')
    expect(formatRelative('2026-12-06T11:55:00Z', now)).toBe('há 5 min')
    expect(formatRelative('2026-12-06T09:00:00Z', now)).toBe('há 3 h')
    expect(formatRelative('2026-12-05T11:00:00Z', now)).toBe('há 1 dia')
    expect(formatRelative('2026-12-01T12:00:00Z', now)).toBe('há 5 dias')
    expect(formatWait(1)).toBe('1 segundo')
    expect(formatWait(45)).toBe('45 segundos')
    expect(formatWait(190)).toBe('4 minutos')
  })
  it('iniciais', () => {
    expect(initials('Fulano de Tal')).toBe('FD')
    expect(initials('  ana ')).toBe('A')
    expect(initials('')).toBe('?')
  })
})
