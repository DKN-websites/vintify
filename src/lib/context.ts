import { AsyncLocalStorage } from "async_hooks";

/**
 * The signed-in user for the current request or job. Every data function reads the user from
 * here, so one account can never see another's items, deals or eBay connection.
 */
export interface CtxUser { id: string; email: string; is_admin: number }

const g = globalThis as unknown as { __vintifyAls?: AsyncLocalStorage<CtxUser> };
const als = (g.__vintifyAls ??= new AsyncLocalStorage<CtxUser>());

export function runAs<T>(user: CtxUser, fn: () => T): T {
  return als.run(user, fn);
}
export function me(): CtxUser {
  const u = als.getStore();
  if (!u) throw new Error("No signed-in user for this request.");
  return u;
}
export const uid = () => me().id;
