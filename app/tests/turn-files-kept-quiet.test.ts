import { strictEqual } from "node:assert";
import { describe, it } from "node:test";
// The SDK root pulls the design tokens' build output; the notice module alone
// is the report the adapter files (`engine-adapter/src/feed-output.ts`).
import { turnFailureReport } from "../../packages/sdk/src/modules/turns/turn-notices.ts";
import { classifyQuietError } from "../src/lib/quiet-error-class.ts";

// HOUSTON-APP-5PJ: a turn's sync kept a newer copy another writer saved
// (a delete it skipped, or its own version saved beside the newer one). The
// chat line tells the person; the report must be the class's one counted
// warning, never an error-level issue per turn.

function filesNotSaved(counts: Record<string, number>) {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  return {
    feed_type: "system_message",
    notice: "files_not_saved",
    data: "Some files from this reply could not be saved: notes.md",
    noticeData: {
      unsavedFiles: {
        files: [{ path: "notes.md", reason: Object.keys(counts)[0] }],
        total,
        counts,
      },
    },
    turnId: "t1",
  };
}

function classify(item: unknown) {
  const report = turnFailureReport(item, "s1");
  strictEqual(report?.source, "turn_files_not_saved");
  return classifyQuietError(report.error);
}

describe("a turn's files kept because another writer changed them", () => {
  it("reports a kept delete as the quiet class", () => {
    strictEqual(
      classify(filesNotSaved({ delete_kept: 1 })),
      "files_changed_elsewhere",
    );
  });

  it("reports a conflict copy beside the newer file as the quiet class", () => {
    strictEqual(
      classify(filesNotSaved({ conflict_copy: 2, delete_kept: 1 })),
      "files_changed_elsewhere",
    );
  });

  it("keeps a report with a lost or refused file an error", () => {
    for (const lost of ["conflict", "too_large", "out_of_scope"])
      strictEqual(
        classify(filesNotSaved({ delete_kept: 1, [lost]: 1 })),
        null,
        lost,
      );
  });

  it("keeps a setup failure an error", () => {
    const report = turnFailureReport({
      feed_type: "system_message",
      notice: "agent_setup_failed",
      cause: "hydrate_failed",
    });
    strictEqual(classifyQuietError(report?.error), null);
  });
});
