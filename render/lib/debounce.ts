export interface KeyedDebouncer<K extends string> {
  schedule(params: { readonly key: K; readonly fn: () => void }): void;
  flush(key: K): void;
  cancelAll(): void;
}

export function createKeyedDebouncer<K extends string>(params: {
  readonly delayMs: number;
}): KeyedDebouncer<K> {
  const timers = new Map<K, ReturnType<typeof setTimeout>>();
  const callbacks = new Map<K, () => void>();

  return {
    schedule: ({ key, fn }) => {
      const existing = timers.get(key);
      if (existing !== undefined) {
        clearTimeout(existing);
      }
      callbacks.set(key, fn);
      const timer = setTimeout(() => {
        timers.delete(key);
        const cb = callbacks.get(key);
        callbacks.delete(key);
        cb?.();
      }, params.delayMs);
      timers.set(key, timer);
    },

    flush: (key) => {
      const existing = timers.get(key);
      if (existing !== undefined) {
        clearTimeout(existing);
        timers.delete(key);
      }
      const cb = callbacks.get(key);
      callbacks.delete(key);
      cb?.();
    },

    cancelAll: () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
      callbacks.clear();
    },
  };
}
