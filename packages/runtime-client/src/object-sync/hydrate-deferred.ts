import type { HydrateCandidate } from "./hydrate-candidates";
import {
  HydrateClaims,
  type HydrateDownloadState,
  type HydrateEntry,
} from "./hydrate-download";
import { admitLater, type Settled } from "./hydrate-later";
import { HydrateLimitError, listedBytes } from "./hydrate-limit";
import type { ObjectMetadata } from "./object-manifest";

async function admitted(opts: {
  listedLater?: Promise<Settled<readonly ObjectMetadata[]>>;
  admit: Parameters<typeof admitLater>[1];
  refusal?: HydrateLimitError;
}): Promise<HydrateCandidate[]> {
  const settled = await opts.listedLater;
  if (!settled) return [];
  if (!settled.ok) throw opts.refusal ?? settled.error;
  return admitLater(settled.value, opts.admit);
}

export function startDeferredPhase(opts: {
  later: readonly HydrateCandidate[];
  listedLater?: Promise<Settled<readonly ObjectMetadata[]>>;
  admit: Parameters<typeof admitLater>[1];
  refusal?: HydrateLimitError;
  sizes: ReadonlyMap<string, number>;
  maxBytes: number;
  state: HydrateDownloadState;
  download: (entries: HydrateEntry[], claims?: HydrateClaims) => Promise<void>;
  onListed?: (rels: readonly string[]) => void;
  /** Hold the bulk download until `loadAll` (HydrateOptions.deferOnDemand);
   *  the signal ends the wait when the hydration stops. */
  onDemand?: { signal: AbortSignal };
}): {
  run: () => Promise<void>;
  prioritize: (rels: readonly string[]) => void;
  loadAll: () => void;
} {
  let entries: ReadonlyMap<string, HydrateEntry> | undefined;
  const promoted: Promise<void>[] = [];
  let wanted = false;
  let wake: () => void = () => undefined;
  const untilWanted = (signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      if (signal.aborted) return reject(signal.reason);
      const onAbort = () => reject(signal.reason);
      signal.addEventListener("abort", onAbort, { once: true });
      wake = () => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      };
    });
  // One download for every rel asked at once, so a folder's files share
  // batched reads instead of one store round trip each. A link lands only
  // with the whole set, whose files it is checked against (hydrate-links.ts),
  // so asking for one on demand starts the whole set.
  const prioritize = (rels: readonly string[]) => {
    const batch: HydrateEntry[] = [];
    for (const rel of rels) {
      const entry = entries?.get(rel);
      if (!entry || opts.state.failed) continue;
      if (entry.link !== undefined) {
        if (opts.onDemand) loadAll();
        continue;
      }
      if (!claims.take(rel)) {
        claims.want(rel);
        continue;
      }
      batch.push(entry);
    }
    if (batch.length === 0) return;
    promoted.push(
      opts.download(batch).then(
        () => undefined,
        (error: unknown) => opts.state.fail(error),
      ),
    );
  };
  const loadAll = () => {
    wanted = true;
    wake();
  };
  const claims = new HydrateClaims((rel) => prioritize([rel]));
  return {
    async run() {
      const extra = await admitted(opts);
      const all = [...opts.later, ...extra];
      opts.onListed?.(all.map(({ rel }) => rel));
      if (opts.refusal) throw opts.refusal;
      const bytes = listedBytes(all, opts.sizes);
      if (bytes > opts.maxBytes)
        throw new HydrateLimitError(opts.maxBytes, bytes);
      entries = new Map(all.map((entry) => [entry.rel, entry]));
      if (opts.onDemand && !wanted) await untilWanted(opts.onDemand.signal);
      await opts.download(all, claims);
      while (promoted.length > 0) await Promise.all(promoted.splice(0));
      if (opts.state.failed) throw opts.state.firstError;
    },
    prioritize,
    loadAll,
  };
}
