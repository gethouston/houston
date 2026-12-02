import { expect, it } from "vitest";
import { encodeInteractionAnswersMessage } from "./interaction-answers-marker";

it("resumes a skipped first-day question with a readable instruction", () => {
  const line =
    "Skipped these questions. Please continue without asking them again.";
  const identity = (value: string) => value;
  const message = encodeInteractionAnswersMessage({
    answers: [],
    hasQuestionSteps: true,
    skippedQuestionsLine: line,
    connectedNames: [],
    skippedConnectNames: [],
    credentialedNames: [],
    skippedCredentialNames: [],
    finishedScreens: [],
    skippedScreens: [],
    handsOnRedirects: [],
    connectRedirects: [],
    credentialRedirects: [],
    signedIn: false,
    signinSkipped: false,
    connectedLine: identity,
    skippedConnectLine: identity,
    credentialedLine: identity,
    skippedCredentialLine: identity,
    signedInLine: "",
    skippedSigninLine: "",
    signedInFollowup: "",
    connectRedirectLine: identity,
    credentialRedirectLine: identity,
    signinRedirectLine: identity,
    credentialedFollowup: "",
    handsOnLine: identity,
    handsOnSkippedLine: identity,
    handsOnRedirectLine: identity,
  });
  expect(message).toBe(
    `<!--houston:interaction-answers ${JSON.stringify({ lines: [{ answer: line }] })}-->\n\n${line}`,
  );
});
