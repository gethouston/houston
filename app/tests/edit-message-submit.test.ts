import { deepStrictEqual, strictEqual } from "node:assert";
import { beforeEach, it } from "node:test";

// HOUSTON-APP-5PE: a failed edit-and-resend was reported twice. `call()`
// reported the rewind's failure, then the inline editor's awaited submit
// rejected into the global unhandled-rejection handler, which filed it again.

import { AGENT_WARMING_ERROR_NAME } from "../src/lib/agent-warming-refusal.ts";
import {
  EDIT_REFUSED_CLASS,
  editRefusalReport,
  submitMessageEdit,
} from "../src/lib/edit-message-submit.ts";
import { markToldUser } from "../src/lib/user-told-mark.ts";

const reported: unknown[] = [];
const onFailed = (err: unknown) => {
  reported.push(err);
};

let steps: string[] = [];
beforeEach(() => {
  steps = [];
  reported.length = 0;
});

const record = (step: string) => () => {
  steps.push(step);
};
const sends = async () => {
  steps.push("send");
};

it("rewinds, closes the editor, then sends the edited text", async () => {
  await submitMessageEdit({
    truncate: async () => ({ ok: true, removed: 2 }),
    onRewound: record("rewound"),
    onRefused: record("refused"),
    send: sends,
    onFailed,
  });
  deepStrictEqual(steps, ["rewound", "send"]);
  strictEqual(reported.length, 0);
});

it("a refusal tells the person, keeps the editor open and sends nothing", async () => {
  const refusals: string[] = [];
  await submitMessageEdit({
    truncate: async () => ({ ok: false, refusal: "conversation_gone" }),
    onRewound: record("rewound"),
    onRefused: (refusal) => refusals.push(refusal),
    send: sends,
    onFailed,
  });
  deepStrictEqual(refusals, ["conversation_gone"]);
  deepStrictEqual(steps, []);
  strictEqual(reported.length, 0);
});

it("a failed rewind resolves, reports once and sends nothing", async () => {
  const failure = new Error("engine request failed (500)");
  await submitMessageEdit({
    truncate: () => Promise.reject(failure),
    onRewound: record("rewound"),
    onRefused: record("refused"),
    send: sends,
    onFailed,
  });
  deepStrictEqual(steps, []);
  deepStrictEqual(reported, [failure]);
});

it("a failed resend after the rewind resolves too", async () => {
  const failure = new Error("send failed");
  await submitMessageEdit({
    truncate: async () => ({ ok: true, removed: 0 }),
    onRewound: record("rewound"),
    onRefused: record("refused"),
    send: () => Promise.reject(failure),
    onFailed,
  });
  deepStrictEqual(steps, ["rewound"]);
  deepStrictEqual(reported, [failure]);
});

// A failure `call()` already explained with expected-state copy (plan limit,
// needs_upgrade) is a business state: reporting it again files a Sentry bug.
it("a failure the user was already told about is not reported again", async () => {
  const told = new Error("plan message limit");
  markToldUser(told);
  await submitMessageEdit({
    truncate: async () => ({ ok: true, removed: 1 }),
    onRewound: record("rewound"),
    onRefused: record("refused"),
    send: () => Promise.reject(told),
    onFailed,
  });
  deepStrictEqual(steps, ["rewound"]);
  deepStrictEqual(reported, []);
});

it("the warming guard's refusal is not reported", async () => {
  const warming = new Error("almost ready");
  warming.name = AGENT_WARMING_ERROR_NAME;
  await submitMessageEdit({
    truncate: () => Promise.reject(warming),
    onRewound: record("rewound"),
    onRefused: record("refused"),
    send: sends,
    onFailed,
  });
  deepStrictEqual(reported, []);
});

it("the two misses file one quiet fingerprinted report; a racing turn files none", () => {
  for (const refusal of ["conversation_gone", "turn_not_found"] as const) {
    const report = editRefusalReport(refusal);
    deepStrictEqual(report?.options.fingerprint, [EDIT_REFUSED_CLASS]);
    strictEqual(report?.options.level, "warning");
    strictEqual(report?.options.tags.quiet_class, EDIT_REFUSED_CLASS);
    strictEqual(report?.options.tags.refusal, refusal);
  }
  strictEqual(editRefusalReport("turn_running"), null);
});
