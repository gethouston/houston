import { clearLocalPref, readLocalPref } from "./device-prefs";

/** The raw diagnostic of a store that refused, for the two notes below. */
function storageReason(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * The same two calls for an ACCOUNT key's pre-fix device copy, where the host
 * is the source of truth and has already answered: a store that refuses the
 * read holds no copy this build could lift anyway, and one that refuses the
 * removal leaves a copy nothing reads (the lift runs only when the host answers
 * null). Rejecting the account read or write over either would turn a
 * preference that DID land on the host into a failure the user cannot act on,
 * so both stay diagnostics.
 */
export function legacyLocalPref(key: string): string | null {
  try {
    return readLocalPref(key);
  } catch (err) {
    console.warn(
      `[engine-adapter] device copy of "${key}" unreadable, nothing to lift: ${storageReason(err)}`,
    );
    return null;
  }
}

export function dropLegacyLocalPref(key: string): void {
  try {
    clearLocalPref(key);
  } catch (err) {
    console.warn(
      `[engine-adapter] device copy of "${key}" left behind, the account value wins: ${storageReason(err)}`,
    );
  }
}
