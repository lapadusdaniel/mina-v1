// Why a gallery could not become active again: the Free limit has its own message.
export function activationErrorKey(error, fallbackKey) {
  return String(error?.code || '').endsWith('resource-exhausted') ? 'galleries.free_limit_reached' : fallbackKey
}
