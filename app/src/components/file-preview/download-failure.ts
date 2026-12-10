import type { TFunction } from "i18next";
import { showErrorToast, showExpectedStateToast } from "../../lib/error-toast";
import { FILE_READ_REFUSAL_COPY, fileReadRefusal } from "../../lib/file-gone";

/**
 * Surface a failed Download click in the preview panel. The fallback offers
 * Download even after the preview read was refused, so the click's read is
 * usually refused the same way: a gone file or a link outside the agent's
 * files is the user's state (`fileReadRefusal`), shown with its authored copy
 * and not reported (the download already sent an outside link's quiet
 * warning). Anything else is a fault and reports.
 */
export function surfaceDownloadFailure(
  error: unknown,
  t: TFunction<"agents">,
): void {
  const refusal = fileReadRefusal(error);
  if (!refusal) {
    showErrorToast("download_file", "File download failed", error);
    return;
  }
  const copy = FILE_READ_REFUSAL_COPY[refusal];
  showExpectedStateToast(t(copy.title), t(copy.description));
}
