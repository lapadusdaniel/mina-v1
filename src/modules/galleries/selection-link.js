// Personal link that opens a client's own selection on another device.
// It travels after "#", which browsers do not send to the server.

const PREFIX = '#selectie='

export function buildSelectionLink(href, name, token) {
  if (!name || !token) return ''
  const bytes = new TextEncoder().encode(JSON.stringify([name, token]))
  const code = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${String(href).split('#')[0]}${PREFIX}${code}`
}

export function readSelectionLink(hash) {
  if (!String(hash || '').startsWith(PREFIX)) return null
  try {
    const code = hash.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(code), (char) => char.charCodeAt(0))
    const [name, token] = JSON.parse(new TextDecoder().decode(bytes))
    if (typeof name !== 'string' || !name.trim() || name.length > 120) return null
    if (typeof token !== 'string' || token.length < 32 || token.length > 200) return null
    return { name: name.trim(), token }
  } catch {
    return null
  }
}
