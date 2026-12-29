import { readMintedCredential } from "./anthropic-cli-credential";
import type { AnthropicLoginDeps } from "./anthropic-cli-login";
import type {
  AnthropicLoginCallbacks,
  LoginChild,
  VisitState,
} from "./anthropic-cli-output";
import {
  CliUnavailableError,
  extractVisitUrl,
  scrubTokens,
  wireLines,
} from "./anthropic-cli-output";
import { isAnthropicToken, storeAnthropicToken } from "./anthropic-setup-token";

/**
 * Drives one spawned `claude auth login` child: waits for the authorize URL,
 * relays the user's paste, and reads the minted credential back on exit 0.
 * The module note in anthropic-cli-login.ts explains the whole flow.
 */
export async function driveCliLogin(
  child: LoginChild,
  cb: AnthropicLoginCallbacks,
  deps: AnthropicLoginDeps,
  dir: string,
): Promise<void> {
  const tail: string[] = [];
  let url: string | null = null;
  let urlFoundResolve!: () => void;
  const urlFound = new Promise<void>((r) => {
    urlFoundResolve = r;
  });
  // One visit state per stream: a stderr line arriving between stdout's
  // `visit:` and its URL line must not end the wait for that URL.
  const onLine = (visit: VisitState) => (line: string) => {
    const t = line.trim();
    if (t) tail.push(t);
    if (tail.length > 12) tail.shift();
    if (url) return;
    const u = extractVisitUrl(line, visit);
    if (u) {
      url = u;
      urlFoundResolve();
    }
  };
  wireLines(child.stdout, onLine({ awaitingUrl: false }));
  wireLines(child.stderr, onLine({ awaitingUrl: false }));
  const exit = new Promise<number>((resolve, reject) => {
    child.once("exit", (code, signal) => resolve(code ?? (signal ? -1 : 0)));
    child.once("error", (e) =>
      reject(
        new CliUnavailableError(`could not spawn the Claude CLI: ${e.message}`),
      ),
    );
  });

  // Phase 1: the authorize URL — or an exit first, meaning the CLI cannot run
  // here (SIGILL, startup gate): downgradable, nothing was surfaced yet.
  await Promise.race([
    urlFound,
    exit.then((code) => {
      throw new CliUnavailableError(
        `the Claude CLI exited (${code}) before the sign-in URL: ${scrubTokens(tail.join(" | "))}`,
      );
    }),
  ]);
  if (!url) throw new Error("unreachable: URL race settled without a URL");
  cb.onAuth({ url });

  // Phase 2: the user's paste — or the CLI settling on its own (a co-located
  // browser reached its listener: seamless success at exit 0).
  const outcome = await Promise.race([
    cb.onManualCodeInput().then((value) => ({ kind: "input" as const, value })),
    exit.then((code) => ({ kind: "exit" as const, code })),
  ]);
  if (outcome.kind === "input") {
    const pasted = outcome.value.trim();
    if (isAnthropicToken(pasted)) {
      // Power-user escape hatch: an sk-ant-… value in the same input is the
      // old token flow — the CLI child is abandoned (killed in the finally).
      storeAnthropicToken(pasted, deps.storeToken);
      return;
    }
    child.stdin.write(`${pasted}\n`);
  }
  const code = outcome.kind === "exit" ? outcome.code : await exit;
  if (code !== 0)
    throw new Error(
      `Claude sign-in failed (exit ${code}): ${scrubTokens(tail.join(" | "))}`,
    );

  // Read back either way: a CLI that exited 0 without caching a credential
  // fails loud here rather than reporting a connect that never happened.
  const minted = await readMintedCredential(dir, deps);
  if (!deps.sharedLoginDir) deps.storeOauth(minted);
}
