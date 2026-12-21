import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import {
  type IdentityLogLevel,
  type IdentityReadFaultReport,
  setIdentityLogSink,
  setIdentityReadFaultReporter,
} from "../src/lib/identity/log.ts";
import {
  createSessionLoader,
  type SessionLoadDeps,
} from "../src/lib/identity/session-load.ts";
import type { ReadResult } from "../src/lib/identity/session-storage-kv.ts";
import type { Session } from "../src/lib/identity/session.ts";
import { serializeSession } from "../src/lib/identity/session.ts";

// Pure orchestration tests: createSessionLoader is dependency-injected, so the
// read-fault / ACL-rebind logic is exercised WITHOUT Tauri or keychain mode
// (which the real singleton bakes in at build time and can't reach under
// node:test). Mirrors the oauth-attempt.ts unit-test seam.

const SESSION: Session = {
  idToken: "id-token-abc",
  refreshToken: "refresh-token-xyz",
  uid: "uid-1",
  email: "grace@example.com",
  emailVerified: true,
  displayName: "Grace Hopper",
  photoUrl: "https://example.com/grace.png",
  provider: "google.com",
  expiresAt: 1_900_000_000_000,
};
const BLOB = serializeSession(SESSION);

interface Recorder {
  notified: Array<Session | null>;
  rewrites: string[];
  removes: number;
}

function deps(
  read: ReadResult | (() => Promise<ReadResult>),
  overrides: Partial<SessionLoadDeps> = {},
): { deps: SessionLoadDeps; rec: Recorder } {
  const rec: Recorder = { notified: [], rewrites: [], removes: 0 };
  return {
    rec,
    deps: {
      read: typeof read === "function" ? read : async () => read,
      notify: (s) => rec.notified.push(s),
      keychainMode: true,
      rewrite: async (blob) => {
        rec.rewrites.push(blob);
      },
      epoch: () => 0,
      remove: async () => {
        rec.removes += 1;
      },
      ...overrides,
    },
  };
}

/** Let the fire-and-forget rebind promise settle. */
const settle = () => new Promise((r) => setImmediate(r));

describe("session loading", () => {
  afterEach(() => {
    setIdentityLogSink(null);
    setIdentityReadFaultReporter(null);
  });

  test("repeated read faults report once and recovery still broadcasts the session", async () => {
    const reports: IdentityReadFaultReport[] = [];
    setIdentityReadFaultReporter((error) => reports.push(error));
    let read: ReadResult = { ok: false, error: "keychain locked" };
    const { deps: d, rec } = deps(async () => read);
    const load = createSessionLoader(d);
    await load();
    await load();
    assert.deepEqual(reports, [
      { message: "session storage unavailable", osError: null },
    ]);
    assert.deepEqual(rec.notified, []);
    read = { ok: true, value: BLOB };
    assert.deepEqual(await load(), { kind: "session", session: SESSION });
    assert.deepEqual(rec.notified, [SESSION]);
    read = { ok: false, error: "keychain denied" };
    await load();
    assert.deepEqual(reports, [
      { message: "session storage unavailable", osError: null },
    ]);
  });

  test("read fault reports omit paths while the local log keeps the diagnostic", async () => {
    const diagnostics = [
      "read C:\\Users\\Example\\AppData\\Local\\com.houston.app\\auth\\session.dpapi: file in use (os error 32)",
      "create auth dir C:\\Users\\Example\\AppData\\Local\\com.houston.app: denied (os error 5)",
      "read /home/example/com.houston.app/auth/session.auth: denied (os error 13)",
      "keyring get(houston-auth): denied for /home/example",
    ];
    const reports: unknown[] = [];
    const logs: string[] = [];
    setIdentityReadFaultReporter((report) => reports.push(report));
    setIdentityLogSink((_level, message) => logs.push(message));
    for (const error of diagnostics) {
      await createSessionLoader(deps({ ok: false, error }).deps)();
    }
    assert.deepEqual(
      reports,
      [32, 5, 13, null].map((osError) => ({
        message: "session storage unavailable",
        osError,
      })),
    );
    assert.ok(
      diagnostics.every((error) => logs.some((line) => line.includes(error))),
    );
  });

  test("absent and valid sessions do not report read faults", async () => {
    const reports: IdentityReadFaultReport[] = [];
    setIdentityReadFaultReporter((error) => reports.push(error));
    await createSessionLoader(deps({ ok: true, value: null }).deps)();
    await createSessionLoader(deps({ ok: true, value: BLOB }).deps)();
    assert.deepEqual(reports, []);
  });

  test("read fault → unavailable, subscribers are NOT notified", async () => {
    const { deps: d, rec } = deps({ ok: false, error: "keychain locked" });
    const state = await createSessionLoader(d)();
    assert.deepEqual(state, { kind: "unavailable", error: "keychain locked" });
    assert.equal(rec.notified.length, 0, "a fault must never broadcast null");
    assert.equal(rec.rewrites.length, 0);
  });

  test("absent → none, notifies null, no rebind write", async () => {
    const { deps: d, rec } = deps({ ok: true, value: null });
    const state = await createSessionLoader(d)();
    assert.deepEqual(state, { kind: "none" });
    assert.deepEqual(rec.notified, [null]);
    assert.equal(rec.rewrites.length, 0);
  });

  test("corrupt blob → none, notifies null, no rebind write", async () => {
    const { deps: d, rec } = deps({ ok: true, value: "{not json" });
    const state = await createSessionLoader(d)();
    assert.deepEqual(state, { kind: "none" });
    assert.deepEqual(rec.notified, [null]);
    assert.equal(rec.rewrites.length, 0);
  });

  test("valid session → session + notify + ONE ACL rebind write of the same blob", async () => {
    const { deps: d, rec } = deps({ ok: true, value: BLOB });
    const load = createSessionLoader(d);
    const state = await load();
    assert.deepEqual(state, { kind: "session", session: SESSION });
    assert.deepEqual(rec.notified, [SESSION]);
    assert.deepEqual(
      rec.rewrites,
      [BLOB],
      "rebinds the ACL with the exact blob",
    );

    // The rebind is once-per-run: a second load must not rewrite again.
    await load();
    assert.deepEqual(rec.rewrites, [BLOB]);
  });

  test("load resolves without waiting on the rebind write (fire-and-forget)", async () => {
    let resolveWrite!: () => void;
    const { deps: d } = deps(
      { ok: true, value: BLOB },
      {
        rewrite: () =>
          new Promise<void>((resolve) => {
            resolveWrite = resolve;
          }),
      },
    );
    // A hung keychain WRITE must never pin boot: load resolves while pending.
    const state = await createSessionLoader(d)();
    assert.deepEqual(state, { kind: "session", session: SESSION });
    resolveWrite();
  });

  test("a sign-out racing the rebind write re-clears the blob", async () => {
    let epoch = 0;
    let resolveWrite!: () => void;
    const { deps: d, rec } = deps(
      { ok: true, value: BLOB },
      {
        epoch: () => epoch,
        rewrite: () =>
          new Promise<void>((resolve) => {
            resolveWrite = resolve;
          }),
      },
    );
    const state = await createSessionLoader(d)();
    assert.deepEqual(state, { kind: "session", session: SESSION });
    epoch += 1; // clearSession() lands while the maintenance write is in flight
    resolveWrite();
    await settle();
    assert.equal(rec.removes, 1, "the rebind must compensate a raced sign-out");
  });

  test("ACL rebind is skipped off keychain mode", async () => {
    const { deps: d, rec } = deps(
      { ok: true, value: BLOB },
      { keychainMode: false },
    );
    const state = await createSessionLoader(d)();
    assert.deepEqual(state, { kind: "session", session: SESSION });
    assert.equal(rec.rewrites.length, 0, "browser mode never rebinds");
  });

  test("ACL rebind write failure is swallowed (session still returned) and logged", async () => {
    const logged: Array<{ level: IdentityLogLevel; message: string }> = [];
    setIdentityLogSink((level, message) => logged.push({ level, message }));
    const { deps: d } = deps(
      { ok: true, value: BLOB },
      {
        rewrite: async () => {
          throw new Error("keychain write denied");
        },
      },
    );
    const state = await createSessionLoader(d)();
    // The maintenance write failing must NOT affect the returned session.
    assert.deepEqual(state, { kind: "session", session: SESSION });
    await settle();
    assert.ok(
      logged.some(
        (l) =>
          l.level === "error" && l.message.includes("ACL rebind write failed"),
      ),
      "the swallowed rebind failure must be logged",
    );
  });
});
