import type { TurnFilesystemPreparation } from "./turn-filesystem";

/** What a whole-tree tool does first: start every deferred file of a
 *  claimed turn, which otherwise loads only the files its tools name. */
export function loadingAllFiles<T extends TurnFilesystemPreparation>(
  preparation: T,
): T {
  preparation.filesystem.deferredGate?.demandAll();
  return preparation;
}
