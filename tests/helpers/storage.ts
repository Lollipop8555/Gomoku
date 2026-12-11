/**
 * Minimal Storage implementation for the node test environment, installed
 * before `useMatch` is imported (static import order guarantees this).
 */
function makeStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => {
      map.clear()
    },
    getItem: (key: string) => (map.has(key) ? (map.get(key) as string) : null),
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key)
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value))
    },
  }
}

Object.defineProperty(globalThis, 'localStorage', {
  value: makeStorage(),
  configurable: true,
  writable: true,
})
Object.defineProperty(globalThis, 'sessionStorage', {
  value: makeStorage(),
  configurable: true,
  writable: true,
})
