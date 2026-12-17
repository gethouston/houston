import { feedItemsToMessages, startedMissions } from "@houston-ai/chat";
import { HoustonClient } from "@houston/engine-adapter/client";
import {
  type CachedFrame,
  type CacheRecord,
  type ConversationCacheBackend,
  setConversationCacheBackend,
  setConversationCacheIdentity,
} from "@houston/engine-adapter/conversation-cache";
import { conversationStore } from "@houston/engine-adapter/vm";
import { conversationScope, historyToFeed } from "@houston/sdk";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { computeTurnEndSummary } from "../../../ui/chat/src/turn-tools";

/**
 * loadChatHistory × the local conversation cache (HOU-712): opening a cloud
 * chat paints the VM from the cached transcript IMMEDIATELY — even while the
 * gateway holds the history read for an engine-pod cold start — and every
 * successful OPEN refreshes the cache. A BULK scan read (`observe: false`,
 * mission search) leaves the cache alone (HOU-941): its window is partial and
 * a board-wide scan must not churn/prune the store once per mission. A 404
 * with a cached transcript KEEPS
 * and serves the local copy (HOU-731): the pod may have lost or not yet
 * restored its data, and the cache is the user's only surviving transcript.
 * Deleting the chat (user intent) is what drops the cache entry.
 */

function memoryBackend() {
  const map = new Map<string, CacheRecord>();
  const backend: ConversationCacheBackend = {
    get: async (key) => map.get(key) ?? null,
    set: async (key, record) => {
      map.set(key, record);
    },
    delete: async (key) => {
      map.delete(key);
    },
    keysOldestFirst: async () =>
      [...map.entries()]
        .sort(([, a], [, z]) => a.updatedAt - z.updatedAt)
        .map(([key]) => key),
    clear: async () => {
      map.clear();
    },
  };
  return { map, backend };
}

const GW = "https://gateway.example";

function fakeJwt(sub: string): string {
  const b64u = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64u({ alg: "none" })}.${b64u({ sub })}.sig`;
}

const CACHED: CachedFrame[] = [
  { feed_type: "user_message", data: "cached question" },
  { feed_type: "assistant_text", data: "cached answer" },
];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function vmFeed(agentPath: string, sessionKey: string): unknown[] {
  const snap = conversationStore.getSnapshot(
    conversationScope(agentPath, sessionKey),
  ) as { feed?: { feed_type: string; data: unknown }[] } | undefined;
  return (snap?.feed ?? []).map((f) => ({
    feed_type: f.feed_type,
    data: f.data,
  }));
}

function fromLocalCopy(agentPath: string, sessionKey: string): unknown {
  const snap = conversationStore.getSnapshot(
    conversationScope(agentPath, sessionKey),
  ) as { historyFromLocalCopy?: true } | undefined;
  return snap?.historyFromLocalCopy;
}

let store: ReturnType<typeof memoryBackend>;
const originalFetch = globalThis.fetch;
let convSeq = 0;

beforeEach(() => {
  store = memoryBackend();
  setConversationCacheBackend(store.backend);
});

afterEach(() => {
  setConversationCacheBackend(undefined);
  setConversationCacheIdentity(() => null);
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

/** A cloud client; its constructor installs the cache identity for GW+sub. */
function cloudClient(): HoustonClient {
  return new HoustonClient({
    baseUrl: GW,
    token: fakeJwt("user-1"),
    controlPlane: true,
  });
}

async function seedCache(agentPath: string, sessionKey: string): Promise<void> {
  await store.backend.set(
    `${GW}|user-1|${encodeURIComponent(agentPath)}|${encodeURIComponent(sessionKey)}`,
    { frames: CACHED, updatedAt: 1 },
  );
}

test("a held history read paints the chat from the cache immediately", async () => {
  const agentPath = "Ws/Agent";
  const sessionKey = `held-${convSeq++}`;
  const client = cloudClient();
  await seedCache(agentPath, sessionKey);
  // The gateway holds the read for a cold pod: the fetch never resolves.
  globalThis.fetch = vi.fn(
    () => new Promise<Response>(() => {}),
  ) as unknown as typeof fetch;

  const pending = client.loadChatHistory(agentPath, sessionKey);
  await vi.waitFor(() => expect(vmFeed(agentPath, sessionKey)).toEqual(CACHED));
  // The read is still held — nothing resolved, nothing threw.
  let settled = false;
  void pending.finally(() => {
    settled = true;
  });
  await new Promise((r) => setTimeout(r, 20));
  expect(settled).toBe(false);
});

test("a successful open refreshes the cache and reseeds the VM", async () => {
  const agentPath = "Ws/Agent";
  const sessionKey = `fresh-${convSeq++}`;
  const client = cloudClient();
  await seedCache(agentPath, sessionKey);
  const messages = [
    { role: "user", content: "cached question", ts: 1 },
    { role: "assistant", content: "cached answer", ts: 2 },
    { role: "user", content: "new question", ts: 3 },
    { role: "assistant", content: "new answer", ts: 4 },
  ];
  globalThis.fetch = vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/messages")) {
      return json(200, { id: sessionKey, title: "t", messages });
    }
    // The post-load observer stream: an empty body ends it immediately.
    return new Response("", { status: 200 });
  }) as unknown as typeof fetch;

  const feed = await client.loadChatHistory(agentPath, sessionKey);
  expect(feed.map((f) => f.data)).toEqual([
    "cached question",
    "cached answer",
    "new question",
    "new answer",
  ]);
  await vi.waitFor(async () => {
    const key = `${GW}|user-1|${encodeURIComponent(agentPath)}|${encodeURIComponent(sessionKey)}`;
    const record = await store.backend.get(key);
    expect(record?.frames.length).toBe(4);
  });
});

test("a cached Manager reply gains its persisted mission receipt on open", async () => {
  const agentPath = "Personal/Assistant";
  const sessionKey = `assistant-${convSeq++}`;
  const client = cloudClient();
  const mission = {
    id: "mission-1",
    title: "Collect documents",
    agent: "Document Collector",
  };
  const messages = [
    { role: "assistant", content: "Let's get it started!" },
    { role: "user", content: "<!--houston:auto_continue-->Begin the handoff" },
    {
      role: "assistant",
      content:
        "First, I'll hire the right person. Done! Now you can see what they're doing.",
      tools: [
        {
          name: "mcp__houston__houston_describe",
          result: "{}",
          isError: false,
        },
        { name: "mcp__houston__houston_call", result: "{}", isError: false },
        {
          name: "mcp__houston__start_mission",
          result: "Started",
          isError: false,
          mission,
        },
        { name: "mcp__houston__suggest_actions", result: "{}", isError: false },
      ],
    },
  ];
  const serverFeed = historyToFeed(messages);
  const cachedFeed = serverFeed.map((frame) =>
    frame.feed_type === "tool_result" && "mission" in frame.data
      ? { ...frame, data: { content: frame.data.content, is_error: false } }
      : frame,
  );
  await store.backend.set(
    `${GW}|user-1|${encodeURIComponent(agentPath)}|${encodeURIComponent(sessionKey)}`,
    { frames: cachedFeed, updatedAt: 1 },
  );
  globalThis.fetch = vi.fn(async (input: unknown) =>
    String(input).includes("/messages")
      ? json(200, { id: sessionKey, title: "Assistant", messages })
      : new Response("", { status: 200 }),
  ) as unknown as typeof fetch;

  await client.loadChatHistory(agentPath, sessionKey);
  const renderedMessages = feedItemsToMessages(
    vmFeed(agentPath, sessionKey) as typeof serverFeed,
  );
  const summary = computeTurnEndSummary(renderedMessages, "ready").get(
    renderedMessages.length - 1,
  );
  expect(summary && startedMissions(summary)).toEqual([mission]);
});

test("a bulk scan read leaves the cache untouched", async () => {
  const agentPath = "Ws/Agent";
  const sessionKey = `scan-${convSeq++}`;
  const client = cloudClient();
  await seedCache(agentPath, sessionKey);
  const messages = [
    { role: "user", content: "cached question", ts: 1 },
    { role: "assistant", content: "cached answer", ts: 2 },
    { role: "user", content: "new question", ts: 3 },
    { role: "assistant", content: "new answer", ts: 4 },
  ];
  globalThis.fetch = vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/messages")) {
      return json(200, { id: sessionKey, title: "t", messages });
    }
    return new Response("", { status: 200 });
  }) as unknown as typeof fetch;

  // Mission search's transcript scan: the read itself works…
  const feed = await client.loadChatHistory(agentPath, sessionKey, {
    observe: false,
  });
  expect(feed).toHaveLength(4);

  // …but its WINDOWED result is never written back over the cached
  // transcript (HOU-941), and the VM of the unopened chat stays unseeded.
  await new Promise((r) => setTimeout(r, 50));
  const key = `${GW}|user-1|${encodeURIComponent(agentPath)}|${encodeURIComponent(sessionKey)}`;
  const record = await store.backend.get(key);
  expect(record?.frames).toEqual(CACHED);
  expect(vmFeed(agentPath, sessionKey)).toEqual([]);
});

test("a 404 with a cached transcript keeps and serves the local copy", async () => {
  const agentPath = "Ws/Agent";
  const sessionKey = `gone-${convSeq++}`;
  const client = cloudClient();
  await seedCache(agentPath, sessionKey);
  globalThis.fetch = vi.fn(async () =>
    json(404, { error: "not found" }),
  ) as unknown as typeof fetch;

  const feed = await client.loadChatHistory(agentPath, sessionKey);
  // The local copy is the answer AND stays painted + persisted: a pod that
  // lost (or hasn't restored) its data must never erase the user's transcript.
  expect(feed).toEqual(CACHED);
  expect(vmFeed(agentPath, sessionKey)).toEqual(CACHED);
  expect((await store.backend.keysOldestFirst()).length).toBe(1);
  // HOUSTON-APP-5PE: the server holds none of these turns, so the VM says the
  // feed is the saved copy and the surface offers no edit on it.
  expect(fromLocalCopy(agentPath, sessionKey)).toBe(true);
});

test("the next read the server answers clears the saved-copy flag", async () => {
  const agentPath = "Ws/Agent";
  const sessionKey = `back-${convSeq++}`;
  const client = cloudClient();
  await seedCache(agentPath, sessionKey);
  globalThis.fetch = vi.fn(async () =>
    json(404, { error: "not found" }),
  ) as unknown as typeof fetch;
  await client.loadChatHistory(agentPath, sessionKey);
  expect(fromLocalCopy(agentPath, sessionKey)).toBe(true);

  globalThis.fetch = vi.fn(async (input: unknown) =>
    String(input).includes("/messages")
      ? json(200, { id: sessionKey, title: "t", messages: [] })
      : new Response("", { status: 200 }),
  ) as unknown as typeof fetch;
  await client.loadChatHistory(agentPath, sessionKey);
  expect(fromLocalCopy(agentPath, sessionKey)).toBeUndefined();
});

test("a 404 with no cached transcript is an empty conversation", async () => {
  const agentPath = "Ws/Agent";
  const sessionKey = `fresh-404-${convSeq++}`;
  const client = cloudClient();
  globalThis.fetch = vi.fn(async () =>
    json(404, { error: "not found" }),
  ) as unknown as typeof fetch;

  const feed = await client.loadChatHistory(agentPath, sessionKey);
  expect(feed).toEqual([]);
  expect(vmFeed(agentPath, sessionKey)).toEqual([]);
  expect(fromLocalCopy(agentPath, sessionKey)).toBeUndefined();
});

test("deleting the chat drops its cached transcript", async () => {
  const agentPath = "Ws/Agent";
  const activityId = `act-${convSeq++}`;
  const sessionKey = `activity-${activityId}`;
  const client = cloudClient();
  await seedCache(agentPath, sessionKey);
  globalThis.fetch = vi.fn(async () =>
    json(200, { ok: true }),
  ) as unknown as typeof fetch;

  await client.deleteActivity(agentPath, activityId);
  await vi.waitFor(async () => {
    expect(await store.backend.keysOldestFirst()).toEqual([]);
  });
});

test("a real failure still surfaces (cache-first never swallows the error)", async () => {
  const agentPath = "Ws/Agent";
  const sessionKey = `boom-${convSeq++}`;
  const client = cloudClient();
  await seedCache(agentPath, sessionKey);
  globalThis.fetch = vi.fn(async () =>
    json(500, { error: "pod exploded" }),
  ) as unknown as typeof fetch;

  await expect(client.loadChatHistory(agentPath, sessionKey)).rejects.toThrow();
  // The cached paint survives the failure — the user keeps their transcript.
  expect(vmFeed(agentPath, sessionKey)).toEqual(CACHED);
});
