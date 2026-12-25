const store = new Map()

export function getCached(key, maxAgeMs) {
  const entry = store.get(key)
  if (!entry) return null
  if (maxAgeMs && Date.now() - entry.at > maxAgeMs) {
    store.delete(key)
    return null
  }
  return entry.value
}

export function setCached(key, value) {
  store.set(key, { value, at: Date.now() })
}

export function invalidateCache(prefix) {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key)
  }
}

export function clearCache() {
  store.clear()
}
