import { AsyncLocalStorage } from 'async_hooks';

// Stores either the base drizzle client or a transaction client (tx)
export const txStorage = new AsyncLocalStorage<unknown>();

export function getClient<T>(fallback: T): T {
  return (txStorage.getStore() as T) || fallback;
}
