import type { UnsavedFileReason } from "@houston/protocol";

/**
 * The unsaved-file reasons that mean another writer changed a file while the
 * turn ran and the sync kept that newer copy: a delete skipped
 * (`delete_kept`), or the turn's version saved beside it (`conflict_copy`).
 * Shared storage working as designed, and the chat line already tells the
 * person (HOUSTON-APP-5PJ). A lost conflict, an over-cap or a refused file
 * is not here: the turn's work did not land, so it stays a bug report.
 */
const KEPT_ELSEWHERE: ReadonlySet<UnsavedFileReason> = new Set([
  "delete_kept",
  "conflict_copy",
]);

/**
 * True for a `turnFailureReport` error whose unsaved files were all kept
 * because another writer changed them. Dependency-free so the app's node:test
 * entry points load it through the `@houston/sdk/files-kept-quiet` subpath.
 * It sits outside `modules/` with `quiet-error-class.ts`: it publishes no
 * operation, so it stays out of the assistant catalog's sources.
 */
export function isFilesChangedElsewhere(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const counts = (error as { unsavedCounts?: unknown }).unsavedCounts;
  if (typeof counts !== "object" || counts === null) return false;
  const reasons = Object.entries(counts)
    .filter(([, n]) => typeof n === "number" && n > 0)
    .map(([reason]) => reason);
  return (
    reasons.length > 0 &&
    reasons.every((r) => KEPT_ELSEWHERE.has(r as UnsavedFileReason))
  );
}
