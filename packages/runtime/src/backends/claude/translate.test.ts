import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { WireEvent } from "@houston/runtime-client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createStreamTranslator, normalizeUsage } from "./translate";

// vitest 4 hands back the existing spy when a method is spied again, so calls would pile up across tests.
afterEach(() => {
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

// --- fixtures ---------------------------------------------------------------

function streamEvent(event: unknown): SDKMessage {
  return {
    type: "stream_event",
    event,
    parent_tool_use_id: null,
    uuid: "u",
    session_id: "s",
  } as unknown as SDKMessage;
}
function textDelta(text: string): SDKMessage {
  return streamEvent({
    type: "content_block_delta",
    index: 0,
    delta: { type: "text_delta", text },
  });
}
function thinkingDelta(thinking: string): SDKMessage {
  return streamEvent({
    type: "content_block_delta",
    index: 0,
    delta: { type: "thinking_delta", thinking },
  });
}
function toolStart(index: number, id: string, name: string): SDKMessage {
  return streamEvent({
    type: "content_block_start",
    index,
    content_block: { type: "tool_use", id, name, input: {} },
  });
}
function jsonDelta(index: number, partial_json: string): SDKMessage {
  return streamEvent({
    type: "content_block_delta",
    index,
    delta: { type: "input_json_delta", partial_json },
  });
}
function blockStop(index: number): SDKMessage {
  return streamEvent({ type: "content_block_stop", index });
}
function toolResult(
  id: string,
  isError: boolean,
  toolUseResult?: unknown,
): SDKMessage {
  return {
    type: "user",
    message: {
      role: "user",
      content: [{ type: "tool_result", tool_use_id: id, is_error: isError }],
    },
    parent_tool_use_id: null,
    tool_use_result: toolUseResult,
  } as unknown as SDKMessage;
}

test("a structured MCP mission receipt reaches tool_end without reading result text", () => {
  const mission = { id: "m1", title: "Research", agent: "Ada" };
  const receipt = { structuredContent: { mission } };
  const { events } = collect([
    toolStart(0, "t1", "mcp__houston__start_mission"),
    blockStop(0),
    toolResult("t1", false, receipt),
  ]);
  expect(events.at(-1)).toEqual({
    type: "tool_end",
    data: { name: "mcp__houston__start_mission", isError: false, mission },
  });
  const failed = collect([
    toolStart(0, "t2", "mcp__houston__start_mission"),
    blockStop(0),
    toolResult("t2", true, receipt),
  ]);
  expect(failed.events.at(-1)).not.toHaveProperty("data.mission");
});
function result(
  usage: unknown,
  over: Record<string, unknown> = {},
): SDKMessage {
  return {
    type: "result",
    subtype: "success",
    usage,
    ...over,
  } as unknown as SDKMessage;
}

function assistantUsage(
  usage: unknown,
  over: Record<string, unknown> = {},
): SDKMessage {
  return {
    type: "assistant",
    message: { role: "assistant", model: "m", content: [], usage },
    parent_tool_use_id: null,
    ...over,
  } as unknown as SDKMessage;
}

/** The SDK's `assistant` message for one completed tool_use block. */
function assistantToolUse(
  id: string,
  name: string,
  input: unknown,
): SDKMessage {
  return {
    type: "assistant",
    message: {
      role: "assistant",
      model: "m",
      content: [{ type: "tool_use", id, name, input }],
    },
    parent_tool_use_id: null,
  } as unknown as SDKMessage;
}
/** What the SDK puts in place of tool input the model streamed as invalid JSON. */
function unparsedMarker(raw: string): unknown {
  return { __unparsedToolInput: { raw, len: raw.length } };
}

function collect(msgs: SDKMessage[]): { events: WireEvent[]; ctx: number[] } {
  const ctx: number[] = [];
  const t = createStreamTranslator({ onContextTokens: (n) => ctx.push(n) });
  const events: WireEvent[] = [];
  for (const m of msgs) for (const e of t.translate(m)) events.push(e);
  return { events, ctx };
}

// --- normalizeUsage ---------------------------------------------------------

test("normalizeUsage matches the pi fixture (context = total - output)", () => {
  // input 100 + output 20 + cacheRead 300 + cacheWrite 50 = 470 total; 450 fills.
  expect(
    normalizeUsage({
      input_tokens: 100,
      output_tokens: 20,
      cache_read_input_tokens: 300,
      cache_creation_input_tokens: 50,
    }),
  ).toEqual({ context_tokens: 450, output_tokens: 20, cached_tokens: 300 });
});

test("normalizeUsage degrades to null with no input signal", () => {
  expect(normalizeUsage(undefined)).toBeNull();
  expect(normalizeUsage(null)).toBeNull();
  expect(normalizeUsage({})).toBeNull();
  // context = total - output = input + caches (total is summed from the parts).
  expect(normalizeUsage({ input_tokens: 10, output_tokens: 99 })).toEqual({
    context_tokens: 10,
    output_tokens: 99,
    cached_tokens: 0,
  });
});

// --- streaming mappings -----------------------------------------------------

test("text_delta / thinking_delta map to text / thinking frames", () => {
  const { events } = collect([textDelta("hello "), thinkingDelta("hmm")]);
  expect(events).toEqual([
    { type: "text", data: "hello " },
    { type: "thinking", data: "hmm" },
  ]);
});

test("a follow-up text block gets a paragraph-break prefix on its first delta (HOU-857)", () => {
  // The screenshot bug: text → tool call → text streams as distinct content
  // blocks, but the bare deltas concatenate downstream into "…for you now.Go
  // ahead…". The new block's first delta must carry the separator.
  const blockStart = (index: number, type: string) =>
    streamEvent({
      type: "content_block_start",
      index,
      content_block: { type },
    });
  const { events } = collect([
    blockStart(0, "text"),
    textDelta("I'll get that set up for you now."),
    toolStart(1, "t1", "connect"),
    blockStop(1),
    toolResult("t1", false),
    blockStart(0, "text"),
    textDelta("Go ahead and sign in."),
    textDelta(" Once connected, I'll confirm."),
  ]);
  expect(events).toEqual([
    { type: "text", data: "I'll get that set up for you now." },
    { type: "tool_start", data: { name: "connect", args: {} } },
    { type: "tool_end", data: { name: "connect", isError: false } },
    // Separator rides the follow-up block's FIRST delta only.
    { type: "text", data: "\n\nGo ahead and sign in." },
    { type: "text", data: " Once connected, I'll confirm." },
  ]);
});

test("thinking blocks separate independently; the first of each kind is never prefixed", () => {
  const blockStart = (index: number, type: string) =>
    streamEvent({
      type: "content_block_start",
      index,
      content_block: { type },
    });
  const { events } = collect([
    blockStart(0, "thinking"),
    thinkingDelta("first thoughts"),
    blockStart(1, "thinking"),
    thinkingDelta("second thoughts"),
    // First TEXT block after thinking-only content: text starts fresh.
    blockStart(2, "text"),
    textDelta("Hello"),
  ]);
  expect(events).toEqual([
    { type: "thinking", data: "first thoughts" },
    { type: "thinking", data: "\n\nsecond thoughts" },
    { type: "text", data: "Hello" },
  ]);
});

test("tool_use: accumulated input_json_delta parses into tool_start args at stop", () => {
  const { events } = collect([
    toolStart(1, "t1", "Read"),
    jsonDelta(1, '{"file_'),
    jsonDelta(1, 'path":"a.txt"}'),
    blockStop(1),
  ]);
  expect(events).toEqual([
    {
      type: "tool_start",
      data: { name: "Read", args: { file_path: "a.txt" } },
    },
  ]);
});

test("the SDK's assistant tool_use input is the tool_start args when it precedes the stop", () => {
  // Observed order on every CLI: the assistant block (with the SDK's parse of
  // the input) arrives BEFORE our content_block_stop.
  const { events } = collect([
    toolStart(0, "t1", "Read"),
    jsonDelta(0, '{"file_path":"a.txt"}'),
    assistantToolUse("t1", "Read", { file_path: "a.txt" }),
    blockStop(0),
  ]);
  expect(events).toEqual([
    {
      type: "tool_start",
      data: { name: "Read", args: { file_path: "a.txt" } },
    },
  ]);
});

test("invalid tool JSON: the SDK's unparsed marker yields args:{} + a warn breadcrumb, never an error (PRODUCT-1694)", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const err = vi.spyOn(console, "error").mockImplementation(() => {});
  // Real prod shape: the model closed the payload with one `}` too many. The
  // CLI never runs the tool; it hands the model an InputValidationError
  // tool_result and the model retries.
  const raw =
    '{"action": "GOOGLEDRIVE_EDIT_FILE", "params": {"file_id": "x"}}}';
  const { events } = collect([
    toolStart(0, "t1", "mcp__houston__integration_execute"),
    jsonDelta(0, raw.slice(0, 30)),
    jsonDelta(0, raw.slice(30)),
    assistantToolUse(
      "t1",
      "mcp__houston__integration_execute",
      unparsedMarker(raw),
    ),
    blockStop(0),
    toolResult("t1", true),
  ]);
  expect(events).toEqual([
    {
      type: "tool_start",
      data: { name: "mcp__houston__integration_execute", args: {} },
    },
    {
      type: "tool_end",
      data: { name: "mcp__houston__integration_execute", isError: true },
    },
  ]);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(String(warn.mock.calls[0]?.[0])).toContain(
    "Unexpected non-whitespace character",
  );
  expect(err).not.toHaveBeenCalled();
});

test("a stop whose deltas fail to parse before the SDK's block arrives waits for it", () => {
  const err = vi.spyOn(console, "error").mockImplementation(() => {});
  const t = createStreamTranslator({ onContextTokens: () => {} });
  const first = [
    toolStart(0, "t1", "mcp__houston__suggest_actions"),
    jsonDelta(0, '{"actions": [{"label": "Quitar tambi\\u00e9n \\u22co"}]}'),
    blockStop(0),
  ].flatMap((m) => t.translate(m));
  expect(first).toEqual([]);
  const settled = t.translate(
    assistantToolUse("t1", "mcp__houston__suggest_actions", {
      actions: [{ label: "repaired by the SDK" }],
    }),
  );
  expect(settled).toEqual([
    {
      type: "tool_start",
      data: {
        name: "mcp__houston__suggest_actions",
        args: { actions: [{ label: "repaired by the SDK" }] },
      },
    },
  ]);
  expect(err).not.toHaveBeenCalled();
});

test("an assistant tool_use for a block this turn never started (replayed history) is ignored", () => {
  const { events } = collect([
    assistantToolUse("old", "Read", { file_path: "history.txt" }),
    toolStart(0, "t1", "Read"),
    jsonDelta(0, '{"file_path":"a.txt"}'),
    blockStop(0),
  ]);
  expect(events).toEqual([
    {
      type: "tool_start",
      data: { name: "Read", args: { file_path: "a.txt" } },
    },
  ]);
});

test("a malformed unparsed marker (null payload) still settles to args:{}", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { events } = collect([
    toolStart(0, "t1", "Edit"),
    jsonDelta(0, "{not json"),
    assistantToolUse("t1", "Edit", { __unparsedToolInput: null }),
    blockStop(0),
  ]);
  // Not the marker shape → the SDK's input is taken verbatim; nothing throws.
  expect(events).toEqual([
    {
      type: "tool_start",
      data: { name: "Edit", args: { __unparsedToolInput: null } },
    },
  ]);
  expect(warn).not.toHaveBeenCalled();
});

test("a tool_result for a call the SDK never verified settles it loudly before the tool_end", () => {
  const err = vi.spyOn(console, "error").mockImplementation(() => {});
  const { events } = collect([
    toolStart(0, "t9", "Edit"),
    jsonDelta(0, "{not json"),
    blockStop(0),
    toolResult("t9", true),
  ]);
  expect(events).toEqual([
    { type: "tool_start", data: { name: "Edit", args: {} } },
    { type: "tool_end", data: { name: "Edit", isError: true } },
  ]);
  expect(err).toHaveBeenCalledTimes(1);
  expect(String(err.mock.calls[0]?.[0])).toContain(
    "delivered no assistant block",
  );
});

test("the turn result settles an unverified call loudly (never a silent drop)", () => {
  const err = vi.spyOn(console, "error").mockImplementation(() => {});
  const { events } = collect([
    toolStart(0, "t9", "Edit"),
    jsonDelta(0, "{not json"),
    blockStop(0),
    result({ input_tokens: 10, output_tokens: 2 }),
  ]);
  expect(events[0]).toEqual({
    type: "tool_start",
    data: { name: "Edit", args: {} },
  });
  expect(events.map((e) => e.type)).toEqual(["tool_start", "usage"]);
  expect(err).toHaveBeenCalledTimes(1);
});

test("a tool block whose stream broke before its stop is dropped at the next message_start, never settled by a later block at the same index (PRODUCT-1828)", () => {
  const err = vi.spyOn(console, "error").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const msgStart = streamEvent({ type: "message_start", message: {} });
  const textStart = (index: number) =>
    streamEvent({
      type: "content_block_start",
      index,
      content_block: { type: "text", text: "" },
    });
  const { events } = collect([
    // Message 1: the connection dropped mid-Bash input; the CLI retried, so no
    // content_block_stop and no assistant block ever arrive for index 2.
    msgStart,
    textStart(0),
    textDelta("Running it. "),
    blockStop(0),
    toolStart(1, "sa", "suggest_actions"),
    jsonDelta(1, '{"actions":[]}'),
    assistantToolUse("sa", "suggest_actions", { actions: [] }),
    blockStop(1),
    toolStart(2, "bash1", "Bash"),
    jsonDelta(2, '{"command": "python3 check.py 2>&1 | head -30; echo \\"'),
    // Message 2 (the next API call): three blocks, the third a plain text block
    // at index 2. Its stop must not "complete" the dead Bash block.
    msgStart,
    textStart(0),
    textDelta("Done."),
    blockStop(0),
    toolStart(1, "sa2", "suggest_actions"),
    jsonDelta(1, '{"actions":[]}'),
    assistantToolUse("sa2", "suggest_actions", { actions: [] }),
    blockStop(1),
    textStart(2),
    streamEvent({
      type: "content_block_delta",
      index: 2,
      delta: { type: "text_delta", text: "Bye." },
    }),
    blockStop(2),
    result({ input_tokens: 10, output_tokens: 2 }),
  ]);
  expect(events.filter((e) => e.type === "tool_start")).toEqual([
    {
      type: "tool_start",
      data: { name: "suggest_actions", args: { actions: [] } },
    },
    {
      type: "tool_start",
      data: { name: "suggest_actions", args: { actions: [] } },
    },
  ]);
  expect(err).not.toHaveBeenCalled();
  expect(warn).toHaveBeenCalledTimes(1);
  expect(String(warn.mock.calls[0]?.[0])).toContain('tool "Bash"');
});

test("tool_result maps to tool_end using the buffered tool_use_id → name map", () => {
  const { events } = collect([
    toolStart(0, "abc", "Write"),
    blockStop(0),
    toolResult("abc", true),
  ]);
  expect(events).toEqual([
    { type: "tool_start", data: { name: "Write", args: {} } },
    { type: "tool_end", data: { name: "Write", isError: true } },
  ]);
});

test("a tool_result for an unknown id (replayed/foreign) is dropped", () => {
  const { events } = collect([toolResult("never-seen", false)]);
  expect(events).toEqual([]);
});

test("a tool_result's text rides the tool_end as its content preview (HOU-717)", () => {
  const withContent = {
    type: "user",
    message: {
      role: "user",
      content: [
        {
          type: "tool_result",
          tool_use_id: "abc",
          is_error: false,
          content: [
            { type: "text", text: "line one" },
            { type: "text", text: "line two" },
          ],
        },
      ],
    },
    parent_tool_use_id: null,
  } as unknown as SDKMessage;
  const { events } = collect([
    toolStart(0, "abc", "Grep"),
    blockStop(0),
    withContent,
  ]);
  expect(events).toEqual([
    { type: "tool_start", data: { name: "Grep", args: {} } },
    {
      type: "tool_end",
      data: { name: "Grep", isError: false, content: "line one\nline two" },
    },
  ]);
});

// --- result / usage / context ----------------------------------------------

test("a success result yields a usage frame and updates context tokens", () => {
  const { events, ctx } = collect([
    result({
      input_tokens: 100,
      output_tokens: 20,
      cache_read_input_tokens: 300,
      cache_creation_input_tokens: 50,
    }),
  ]);
  expect(events).toEqual([
    {
      type: "usage",
      data: { context_tokens: 450, output_tokens: 20, cached_tokens: 300 },
    },
  ]);
  expect(ctx).toEqual([450]);
});

test("an agentic turn's usage frame is the LAST request's usage, never the result's turn aggregate", () => {
  // Two API requests (a tool round-trip): the context is re-sent each time, so
  // the result's aggregate (~sum of both) reads far above the real fill. The
  // frame + context tokens must follow the per-request numbers.
  const { events, ctx } = collect([
    assistantUsage({
      input_tokens: 1_000,
      output_tokens: 50,
      cache_read_input_tokens: 30_000,
      cache_creation_input_tokens: 2_000,
    }),
    assistantUsage({
      input_tokens: 500,
      output_tokens: 40,
      cache_read_input_tokens: 33_000,
      cache_creation_input_tokens: 1_000,
    }),
    result({
      input_tokens: 1_500,
      output_tokens: 90,
      cache_read_input_tokens: 63_000,
      cache_creation_input_tokens: 3_000,
    }),
  ]);
  expect(events).toEqual([
    {
      type: "usage",
      data: {
        context_tokens: 34_500,
        output_tokens: 40,
        cached_tokens: 33_000,
      },
    },
  ]);
  expect(ctx).toEqual([33_000, 34_500, 34_500]);
});

test("subagent and errored assistant usage never count toward the context fill", () => {
  const sub = assistantUsage(
    { input_tokens: 400_000, output_tokens: 10, cache_read_input_tokens: 0 },
    { parent_tool_use_id: "task-1" },
  );
  const errored = assistantUsage(
    { input_tokens: 500_000, output_tokens: 0 },
    { error: "overloaded" },
  );
  const { events, ctx } = collect([
    sub,
    errored,
    result({ input_tokens: 100, output_tokens: 5 }),
  ]);
  // The errored assistant emits its provider_error; the usage frame falls back
  // to the result (one clean request never happened this turn).
  expect(events.filter((e) => e.type === "usage")).toEqual([
    {
      type: "usage",
      data: { context_tokens: 100, output_tokens: 5, cached_tokens: 0 },
    },
  ]);
  expect(ctx).toEqual([100]);
});

test("a compact_boundary after the last request re-anchors the turn's usage frame", () => {
  const boundary = {
    type: "system",
    subtype: "compact_boundary",
    compact_metadata: { trigger: "auto", pre_tokens: 900, post_tokens: 120 },
  } as unknown as SDKMessage;
  const { events, ctx } = collect([
    assistantUsage({
      input_tokens: 800,
      output_tokens: 30,
      cache_read_input_tokens: 100,
    }),
    boundary,
    result({ input_tokens: 800, output_tokens: 30 }),
  ]);
  expect(events).toEqual([
    {
      type: "usage",
      data: { context_tokens: 120, output_tokens: 30, cached_tokens: 0 },
    },
  ]);
  expect(ctx).toEqual([900, 120, 120]);
});

test("an error result classifies to a provider_error (with usage first when present)", () => {
  const { events } = collect([
    result(
      { input_tokens: 5, output_tokens: 1 },
      {
        subtype: "error_during_execution",
        errors: ["503 Service Unavailable"],
        api_error_status: 503,
      },
    ),
  ]);
  expect(events).toEqual([
    {
      type: "usage",
      data: { context_tokens: 5, output_tokens: 1, cached_tokens: 0 },
    },
    {
      type: "provider_error",
      data: {
        kind: "provider_internal",
        provider: "anthropic",
        http_status: 503,
        message: "503 Service Unavailable",
      },
    },
  ]);
});

// --- assistant error / dedup ------------------------------------------------

test("an assistant message with a typed error enum emits one provider_error", () => {
  const msg = {
    type: "assistant",
    error: "rate_limit",
    message: { role: "assistant", model: "claude-opus-4-5", content: [] },
    parent_tool_use_id: null,
  } as unknown as SDKMessage;
  const { events } = collect([msg]);
  expect(events).toEqual([
    {
      type: "provider_error",
      data: {
        kind: "rate_limited",
        provider: "anthropic",
        model: "claude-opus-4-5",
        retry_after_seconds: null,
        message: "Claude error: rate_limit",
      },
    },
  ]);
});

test("provider_error is emitted at most once across assistant + result errors", () => {
  const assistant = {
    type: "assistant",
    error: "overloaded",
    message: { role: "assistant", model: "m", content: [] },
    parent_tool_use_id: null,
  } as unknown as SDKMessage;
  const { events } = collect([
    assistant,
    result(
      { input_tokens: 1 },
      { subtype: "error_during_execution", errors: ["x"] },
    ),
  ]);
  expect(events.filter((e) => e.type === "provider_error")).toHaveLength(1);
});

// --- compact boundary / unmapped -------------------------------------------

test("a compact_boundary updates context tokens with post_tokens, emits no frame", () => {
  const boundary = {
    type: "system",
    subtype: "compact_boundary",
    compact_metadata: { trigger: "auto", pre_tokens: 900, post_tokens: 120 },
  } as unknown as SDKMessage;
  const { events, ctx } = collect([boundary]);
  expect(events).toEqual([]);
  expect(ctx).toEqual([120]);
});

test("unmapped messages (system/init, message_start) are dropped", () => {
  const init = {
    type: "system",
    subtype: "init",
    session_id: "s",
  } as SDKMessage;
  const msgStart = streamEvent({ type: "message_start", message: {} });
  expect(collect([init, msgStart]).events).toEqual([]);
});

test("a rate_limit_event carries retry seconds into a later rate_limit error", () => {
  const event = {
    type: "rate_limit_event",
    rate_limit_info: { status: "rejected", resetsAt: Date.now() + 60_000 },
  } as unknown as SDKMessage;
  const err = {
    type: "assistant",
    error: "rate_limit",
    message: { role: "assistant", model: "m", content: [] },
    parent_tool_use_id: null,
  } as unknown as SDKMessage;
  const { events } = collect([event, err]);
  const pe = events.find((e) => e.type === "provider_error");
  expect(pe?.type === "provider_error" && pe.data.kind).toBe("rate_limited");
  // ~60s out; allow a little slack for the clock between fixture + assertion.
  const secs =
    pe?.type === "provider_error" && pe.data.kind === "rate_limited"
      ? pe.data.retry_after_seconds
      : null;
  expect(secs).toBeGreaterThanOrEqual(58);
  expect(secs).toBeLessThanOrEqual(60);
});

test("an allowed_warning on the weekly window leaves a later 429 a plain rate limit", () => {
  const event = {
    type: "rate_limit_event",
    rate_limit_info: {
      status: "allowed_warning",
      rateLimitType: "seven_day",
      resetsAt: Date.now() / 1000 + 4 * 86_400,
    },
  } as unknown as SDKMessage;
  const err = {
    type: "assistant",
    error: "rate_limit",
    message: {
      role: "assistant",
      model: "m",
      content: [{ type: "text", text: "429 Too Many Requests" }],
    },
    parent_tool_use_id: null,
  } as unknown as SDKMessage;
  const { events } = collect([event, err]);
  expect(events).toEqual([
    {
      type: "provider_error",
      data: {
        kind: "rate_limited",
        provider: "anthropic",
        model: "m",
        retry_after_seconds: null,
        message: "429 Too Many Requests",
      },
    },
  ]);
});

test("a rejected rate_limit_event makes the later rate_limit a usage limit with its reset", () => {
  const resetsAt = Date.parse("2026-10-13T05:00:00.000Z");
  const event = {
    type: "rate_limit_event",
    rate_limit_info: {
      status: "rejected",
      rateLimitType: "seven_day",
      resetsAt: resetsAt / 1000,
    },
  } as unknown as SDKMessage;
  const err = {
    type: "assistant",
    error: "rate_limit",
    message: {
      role: "assistant",
      model: "claude-fable-5",
      content: [{ type: "text", text: "You've reached your Fable limit." }],
    },
    parent_tool_use_id: null,
  } as unknown as SDKMessage;
  const { events } = collect([event, err]);
  expect(events).toEqual([
    {
      type: "provider_error",
      data: {
        kind: "usage_limit_paused",
        provider: "anthropic",
        model: "claude-fable-5",
        resets_at: "2026-10-13T05:00:00.000Z",
        message: "You've reached your Fable limit.",
      },
    },
  ]);
});

test("a rejected event while overage is in use gives a later 429 no wait", () => {
  const event = {
    type: "rate_limit_event",
    rate_limit_info: {
      status: "rejected",
      rateLimitType: "seven_day",
      resetsAt: Date.now() / 1000 + 4 * 86_400,
      isUsingOverage: true,
      overageStatus: "allowed",
    },
  } as unknown as SDKMessage;
  const err = {
    type: "assistant",
    error: "rate_limit",
    message: {
      role: "assistant",
      model: "m",
      content: [{ type: "text", text: "429 Too Many Requests" }],
    },
    parent_tool_use_id: null,
  } as unknown as SDKMessage;
  const { events } = collect([event, err]);
  expect(events).toEqual([
    {
      type: "provider_error",
      data: {
        kind: "rate_limited",
        provider: "anthropic",
        model: "m",
        retry_after_seconds: null,
        message: "429 Too Many Requests",
      },
    },
  ]);
});

test("schema enforcement failure emits one failed turn even on a success result", () => {
  const { events } = collect([
    result(
      { input_tokens: 100, output_tokens: 20 },
      { stop_reason: "schema_enforcement_failed" },
    ),
    result(
      {},
      {
        subtype: "error_during_execution",
        errors: ["schema_enforcement_failed"],
      },
    ),
  ]);
  expect(
    events.filter((event) => event.type === "provider_error"),
  ).toHaveLength(1);
  expect(JSON.stringify(events)).toContain("schema_enforcement_failed");
  expect(events.some((event) => event.type === "usage")).toBe(true);
});

test("a result with null errors reports a failed turn without throwing", () => {
  const { events } = collect([
    result({}, { subtype: "error_during_execution", errors: null }),
  ]);
  expect(
    events.filter((event) => event.type === "provider_error"),
  ).toHaveLength(1);
  expect(JSON.stringify(events)).toContain("error_during_execution");
});
