export interface DeviceInfo {
  label: string
  kind: 'mobile' | 'desktop' | 'unknown'
}

/** Leitura simples do User-Agent só para a pessoa reconhecer o dispositivo na lista de sessões. */
export function describeDevice(userAgent: string | null | undefined): DeviceInfo {
  if (!userAgent) return { label: 'Dispositivo desconhecido', kind: 'unknown' }
  const ua = userAgent

  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Android/i.test(ua)
      ? 'Android'
      : /iPhone|iPad|iPod/i.test(ua)
        ? 'iOS'
        : /Mac OS X|Macintosh/i.test(ua)
          ? 'macOS'
          : /Linux|X11/i.test(ua)
            ? 'Linux'
            : null

  // A ordem importa: Edge e Opera também dizem "Chrome"; o Chrome também diz "Safari".
  const browser = /Edg(e|A|iOS)?\//i.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/i.test(ua)
      ? 'Opera'
      : /Firefox|FxiOS/i.test(ua)
        ? 'Firefox'
        : /Chrome|CriOS/i.test(ua)
          ? 'Chrome'
          : /Safari/i.test(ua)
            ? 'Safari'
            : null

  const kind = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? 'mobile' : 'desktop'
  const label = [browser, os].filter(Boolean).join(' em ')
  return { label: label || 'Dispositivo desconhecido', kind: label ? kind : 'unknown' }
}
