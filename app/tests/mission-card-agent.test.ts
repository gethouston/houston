import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  agentsByPath,
  missionCardAgentName,
} from "../src/components/board/mission-card-agent.ts";
import type { Agent } from "../src/lib/types.ts";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

const agent = (id: string, name: string, folderPath: string): Agent =>
  ({ id, name, folderPath, color: `${id}-color` }) as Agent;

const ROSTER = [
  agent("a1", "Kai", "houston:a1"),
  agent("a2", "Marisol", "houston:a2"),
];

/**
 * Every card on the board said "Houston".
 *
 * The cause was a split identity: a card's COLOUR came from the workspace
 * roster while its NAME came off the swept row, and on the web build that name
 * is stamped by the engine adapter from its own localStorage registry — which
 * does not know the agents the HOST serves. Its fallback was the literal
 * "Houston", so every real agent's card wore the product's name.
 */

describe("missionCardAgentName", () => {
  const byPath = agentsByPath(ROSTER);

  it("names the OWNING agent, from the path the card carries", () => {
    assert.equal(missionCardAgentName(byPath, "houston:a1", "Houston"), "Kai");
    assert.equal(
      missionCardAgentName(byPath, "houston:a2", "Houston"),
      "Marisol",
    );
  });

  it("falls back to the row's name for a path the roster does not hold", () => {
    // An agent moved out of reach mid-sweep, or a row from a workspace the
    // store has not loaded: a stale TRUE name beats a blank chip.
    assert.equal(missionCardAgentName(byPath, "houston:gone", "Ada"), "Ada");
  });

  it("shows nothing at all when neither source knows", () => {
    assert.equal(
      missionCardAgentName(byPath, "houston:gone", undefined),
      undefined,
    );
  });
});

describe("agentsByPath", () => {
  it("keys the roster on the folder path a card carries", () => {
    const byPath = agentsByPath(ROSTER);
    assert.equal(byPath.get("houston:a1")?.name, "Kai");
    assert.equal(byPath.get("nope"), undefined);
  });

  it("is empty for an empty roster", () => {
    assert.equal(agentsByPath([]).size, 0);
  });
});

describe("both board surfaces resolve identity the same way", () => {
  it("takes NAME and COLOUR from the one roster lookup", () => {
    // Two halves of one identity: if they read different sources they can
    // disagree, which is exactly how a card ended up with Kai's colour and
    // Houston's name.
    for (const source of [
      read("../src/components/use-mission-control.ts"),
      read("../src/components/board/use-mission-control-archived.ts"),
    ]) {
      assert.match(source, /group: missionCardAgentName\(/);
      assert.match(source, /agentsByFolderPath\.get\(c\.agent_path\)\?\.color/);
      assert.ok(
        !source.includes("group: c.agent_name"),
        "the swept row's name must not be the card's name",
      );
    }
  });
});
