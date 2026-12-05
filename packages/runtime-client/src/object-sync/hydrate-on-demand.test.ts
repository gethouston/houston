import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";
import { startHydrate } from "./hydrate";
import type { ObjectMetadata } from "./object-manifest";
import { LocalDirStore, type ObjectStore } from "./object-store";

/** A store under `p/` that records every key it reads and every batch. */
function recordingStore(files: string[]) {
  const root = mkdtempSync(join(tmpdir(), "hydrate-on-demand-"));
  for (const rel of files) {
    const path = join(root, "p", ...rel.split("/"));
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, rel);
  }
  const inner = new LocalDirStore(root);
  const reads: string[] = [];
  const batches: string[][] = [];
  const store: ObjectStore = {
    list: (p) => inner.list(p),
    manifest: (p) => inner.manifest(p),
    download: async (key, dest, opts) => {
      reads.push(key.slice("p/".length));
      return inner.download(key, dest, opts);
    },
    downloadMany: async (entries, opts) => {
      batches.push(entries.map(({ key }) => key.slice("p/".length)));
      const outcomes = new Map<string, { status: "ok" }>();
      for (const { key, destFile } of entries) {
        reads.push(key.slice("p/".length));
        await inner.download(key, destFile, opts);
        outcomes.set(key, { status: "ok" });
      }
      return outcomes;
    },
    upload: (s, k, o) => inner.upload(s, k, o),
    delete: (k, o) => inner.delete(k, o),
  };
  return { store, reads, batches };
}

function startOnDemand(
  store: ObjectStore,
  prefix = "p",
  defer = (rel: string) => rel.startsWith("later/"),
) {
  const settled = new Map<string, () => void>();
  const landed = (rel: string) =>
    new Promise<void>((resolve) => settled.set(rel, resolve));
  let listed: () => void = () => undefined;
  const listing = new Promise<void>((resolve) => {
    listed = resolve;
  });
  const started = startHydrate(
    store,
    prefix,
    mkdtempSync(join(tmpdir(), "d-")),
    {
      defer,
      deferOnDemand: true,
      onDeferredListed: () => listed(),
      onDeferredSettled: (rel) => settled.get(rel)?.(),
    },
  );
  return { started, listing, landed };
}

test("an on-demand deferred set reads only what is asked, then the rest on request", async () => {
  const { store, reads } = recordingStore([
    "a.md",
    "later/b.md",
    "later/c.md",
    "later/d.md",
  ]);
  const { started: starting, listing, landed } = startOnDemand(store);
  const started = await starting;
  await started.done;
  await listing;
  const b = landed("later/b.md");
  started.prioritize(["later/b.md"]);
  await b;
  expect([...reads].sort()).toEqual(["a.md", "later/b.md"]);
  expect(started.manifest.has("later/b.md")).toBe(true);
  expect(started.manifest.has("later/c.md")).toBe(false);

  started.loadDeferred();
  await started.deferred;
  expect([...reads].sort()).toEqual([
    "a.md",
    "later/b.md",
    "later/c.md",
    "later/d.md",
  ]);
  expect(started.manifest.has("later/d.md")).toBe(true);
});

test("files asked for together share one batched read", async () => {
  const { store, batches } = recordingStore([
    "a.md",
    "later/b.md",
    "later/c.md",
    "later/d.md",
  ]);
  const { started: starting, listing, landed } = startOnDemand(store);
  const started = await starting;
  await started.done;
  await listing;
  const both = Promise.all([landed("later/b.md"), landed("later/c.md")]);
  started.prioritize(["later/b.md", "later/c.md"]);
  await both;
  expect(batches).toEqual([["later/b.md", "later/c.md"]]);
  started.abort(new Error("turn over"));
  await expect(started.deferred).rejects.toThrow("turn over");
});

test("an on-demand set nobody asked for settles on abort, having read nothing", async () => {
  const { store, reads } = recordingStore(["a.md", "later/b.md"]);
  const { started: starting, listing } = startOnDemand(store);
  const started = await starting;
  await started.done;
  await listing;
  started.abort(new Error("turn over"));
  await expect(started.deferred).rejects.toThrow("turn over");
  expect(reads).toEqual(["a.md"]);
  expect(started.manifest.has("later/b.md")).toBe(false);
});

test("asking for a link on demand lands it with the whole set it is checked against", async () => {
  const meta = (key: string, link?: string): ObjectMetadata => ({
    key,
    generation: "1",
    size: 1,
    md5: "",
    updated: "",
    ...(link ? { link } : {}),
  });
  const agent = "workspaces/ws/agent/later";
  const reads: string[] = [];
  const store: ObjectStore = {
    fileAttrs: true,
    list: async () => [],
    manifest: async () => [
      meta("a.md"),
      meta(`${agent}/env/lib/x.py`),
      meta(`${agent}/env/bin/x`, "../lib/x.py"),
    ],
    download: async (key, dest) => {
      reads.push(key);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, "bytes");
    },
    upload: async () => undefined,
    delete: async () => undefined,
  };
  const { started: starting, listing } = startOnDemand(store, "", (rel) =>
    rel.startsWith(agent),
  );
  const started = await starting;
  await started.done;
  await listing;
  started.prioritize([`${agent}/env/bin/x`]);
  await started.deferred;
  expect(started.manifest.has(`${agent}/env/bin/x`)).toBe(true);
  expect([...reads].sort()).toEqual(["a.md", `${agent}/env/lib/x.py`]);
});
