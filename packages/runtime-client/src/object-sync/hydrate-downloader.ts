import {
  downloadHydrationEntries,
  type HydrateBudget,
  type HydrateClaims,
  type HydrateDownloadState,
  type HydrateEntry,
} from "./hydrate-download";
import { HydrateLimitError } from "./hydrate-limit";
import type { HydrateManifest, HydrateOptions } from "./hydrate-options";
import type { ObjectStore } from "./object-store";
import { withReadTimeout } from "./read-timeout";

/** One hydration's download step: the critical set spends `critical`, a
 *  deferred batch (`later`) its own budget, deadline and parallelism. */
export function hydrationDownloader(ctx: {
  store: ObjectStore;
  prefix: string;
  destDir: string;
  manifest: HydrateManifest;
  sizes: ReadonlyMap<string, number>;
  state: HydrateDownloadState;
  signal: AbortSignal;
  concurrency: number;
  critical: HydrateBudget;
  deferredBudget: HydrateBudget;
  opts: HydrateOptions;
}): (
  batch: HydrateEntry[],
  later?: boolean,
  claims?: HydrateClaims,
) => Promise<void> {
  const { opts, prefix, sizes } = ctx;
  return (batch, later = false, claims) =>
    downloadHydrationEntries({
      store:
        later && opts.deferredReadTimeoutMs !== undefined
          ? withReadTimeout(ctx.store, opts.deferredReadTimeoutMs, (key) =>
              sizes.get(prefix ? key.slice(prefix.length + 1) : key),
            )
          : ctx.store,
      destDir: ctx.destDir,
      entries: batch,
      manifest: ctx.manifest,
      budget: later ? ctx.deferredBudget : ctx.critical,
      concurrency: (later && opts.deferredParallel) || ctx.concurrency,
      ...(later && opts.deferredParallel
        ? { batchParallel: opts.deferredParallel }
        : {}),
      state: ctx.state,
      keepMergeBase: opts.keepMergeBase === true,
      signal: ctx.signal,
      limitError: (observedBytes) =>
        new HydrateLimitError(
          later ? ctx.deferredBudget.maxBytes : ctx.critical.maxBytes,
          observedBytes,
        ),
      ...(claims ? { claims } : {}),
      ...(later && opts.onDeferredSettled
        ? { onSettled: opts.onDeferredSettled }
        : {}),
    });
}
