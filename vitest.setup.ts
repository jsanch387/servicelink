import { vi } from 'vitest';

/**
 * Node 25+ defines `localStorage` as a getter that returns nothing unless
 * `--localstorage-file` is set. jsdom then skips its own Storage, and tests
 * that call `localStorage.clear()` fail. Install one in-memory store when
 * the built-in one is missing.
 */
function installMemoryLocalStorage(): void {
  const current = globalThis.localStorage;
  if (
    current &&
    typeof current.clear === 'function' &&
    typeof current.getItem === 'function'
  ) {
    return;
  }

  const store = new Map<string, string>();
  const memoryStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key) {
      store.delete(key);
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
  };

  for (const target of new Set([globalThis, window])) {
    Object.defineProperty(target, 'localStorage', {
      configurable: true,
      enumerable: true,
      writable: true,
      value: memoryStorage,
    });
  }
}

installMemoryLocalStorage();

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
