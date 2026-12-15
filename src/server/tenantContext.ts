import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

export type TenantContext = "tenant" | "root";

const storage = new AsyncLocalStorage<TenantContext>();

export function runWithTenantContext<T>(
  context: TenantContext,
  callback: () => T,
): T {
  return storage.run(context, callback);
}

export function currentTenantContext(): TenantContext | undefined {
  return storage.getStore();
}
