/** Known data keys used by this small account-scoped storage example. */
export const accountDataKeys = ["preferences", "draft"] as const;
export type AccountDataKey = (typeof accountDataKeys)[number];

/** Key namespace for one app-owned account. Namespacing is not access control. */
export function accountStorageKey(accountId: string, key: AccountDataKey): string {
  if (accountId.length === 0) throw new TypeError("An account id is required.");
  return `yvee-example:account:${encodeURIComponent(accountId)}:${key}`;
}

export interface AccountStorage {
  remove(key: string): unknown;
}

/** Remove the keys declared by this example on logout or account switch. */
export function clearAccountStorage(storage: AccountStorage, accountId: string): void {
  for (const key of accountDataKeys) storage.remove(accountStorageKey(accountId, key));
}
