import { deepStrictEqual, strictEqual } from "node:assert";
import { beforeEach, it } from "node:test";

// HOUSTON-APP-5PE: a failed edit-and-resend was reported twice. `call()`
// reported the rewind's failure, then the inline editor's awaited submit
// rejected into the global unhandled-rejection handler, which filed it again.

import { submitMessageEdit } from "../src/lib/edit-message-submit.ts";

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
    truncate: async () => ({ ok: false, refusal: "turn_not_found" }),
    onRewound: record("rewound"),
    onRefused: (refusal) => refusals.push(refusal),
    send: sends,
    onFailed,
  });
  deepStrictEqual(refusals, ["turn_not_found"]);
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
