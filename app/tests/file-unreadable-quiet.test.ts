import { strictEqual } from "node:assert";
import { describe, it } from "node:test";
import { classifyQuietError } from "../src/lib/quiet-error-class.ts";

// HOUSTON-APP-5MQ: a file picked for a workspace upload (Browse or drag-drop)
// that the browser can no longer read when the upload reaches its bytes (moved,
// deleted, changed, or a cloud-sync placeholder) rejects with a DOMException.
// `classifyQuietError` is the gate every Sentry path runs (`showErrorToast`,
// `reportError`, the global handlers): with no class, `upload_project_files`
// filed an error-level issue per event and the person got no remedy. The class
// it names gets authored copy and one fingerprinted warning instead.

const CHROMIUM_NOT_FOUND =
  "A requested file or directory could not be found at the time an operation was processed.";
const CHROMIUM_NOT_READABLE =
  "The requested file could not be read, typically due to permission problems that have occurred after a reference to a file was acquired.";

describe("a picked file the browser can no longer read", () => {
  it("is the quiet file_unreadable class, not a bug", () => {
    strictEqual(
      classifyQuietError(new DOMException(CHROMIUM_NOT_FOUND, "NotFoundError")),
      "file_unreadable",
    );
    strictEqual(
      classifyQuietError(
        new DOMException(CHROMIUM_NOT_READABLE, "NotReadableError"),
      ),
      "file_unreadable",
    );
  });

  it("leaves the same DOMException names from other APIs to the bug path", () => {
    // A React commit racing a DOM-mutating extension, and the microphone:
    // neither is a file the person picked.
    for (const err of [
      new DOMException(
        "Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node.",
        "NotFoundError",
      ),
      new DOMException("Requested device not found", "NotFoundError"),
      new DOMException("Could not start audio source", "NotReadableError"),
    ]) {
      strictEqual(classifyQuietError(err), null, err.message);
    }
  });

  it("matches only the browser's DOMException, not a look-alike Error", () => {
    const impostor = new Error(CHROMIUM_NOT_FOUND);
    impostor.name = "NotFoundError";
    strictEqual(classifyQuietError(impostor), null);
  });
});
