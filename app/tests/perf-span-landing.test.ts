import { strictEqual } from "node:assert";
import { describe, it } from "node:test";
import { landingScreen } from "../src/lib/perf-span-board.ts";

describe("landingScreen", () => {
  const ui = { viewMode: "agent", agentSection: null, chatAgentId: null };

  it("names an employee's Tasks section the board, on either breakpoint", () => {
    strictEqual(landingScreen(ui, false), "board");
    strictEqual(
      landingScreen({ ...ui, agentSection: "mission-control" }, true),
      "board",
    );
  });

  it("names any other screen by its view", () => {
    strictEqual(
      landingScreen({ ...ui, viewMode: "agents-home" }, true),
      "agents-home",
    );
    strictEqual(
      landingScreen({ ...ui, agentSection: "files" }, false),
      "agent",
    );
  });

  it("names the phone's pushed chat the chat, over whatever is under it", () => {
    strictEqual(landingScreen({ ...ui, chatAgentId: "a" }, true), "chat");
    strictEqual(landingScreen({ ...ui, chatAgentId: "a" }, false), "board");
  });
});
