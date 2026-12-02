import { decodeInteractionAnswersMessage } from "@houston/wire-types/interaction-answers";
import { describe, expect, it } from "vitest";
import { encodeInteractionAnswersMessage } from "./interaction-answers-marker";
import { composeInteractionReply } from "./interaction-reply";

const identity = (value: string) => value;
const questionSteps = [
  { id: "q1", question: "Which project?" },
  { id: "q2", question: "When?" },
  { id: "q3", question: "May the files be deleted?" },
];
const base = {
  answers: [],
  questionSteps,
  hasQuestionSteps: true,
  skippedQuestionsLine: (questions: string[]) =>
    `Skipped without answering: ${questions.join("; ")}. Do not ask again. Not approved.`,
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
} satisfies Parameters<typeof composeInteractionReply>[0];

describe("question skip receipts", () => {
  for (const answeredCount of [0, 1, 3]) {
    it(`names only skipped questions after ${answeredCount} answers`, () => {
      const answers = questionSteps.slice(0, answeredCount).map((step) => ({
        stepId: step.id,
        question: step.question,
        answer: "Answer",
      }));
      const skipped = questionSteps
        .slice(answeredCount)
        .map((step) => step.question);
      const expectedLines = [
        ...answers.map(({ question, answer }) => `${question}: ${answer}`),
        ...(skipped.length ? [base.skippedQuestionsLine(skipped)] : []),
      ];
      const args = { ...base, answers };
      const body = composeInteractionReply(args);
      const message = encodeInteractionAnswersMessage(args);
      expect(body).toBe(expectedLines.join("\n"));
      expect(message.endsWith(`\n\n${body}`)).toBe(true);
      expect(decodeInteractionAnswersMessage(message)).toEqual({
        lines: [
          ...answers.map(({ question, answer }) => ({ question, answer })),
          ...(skipped.length
            ? [{ answer: base.skippedQuestionsLine(skipped) }]
            : []),
        ],
      });
    });
  }

  it("matches answers by step id when two questions have the same wording", () => {
    const args = {
      ...base,
      questionSteps: [
        { id: "a", question: "Continue?" },
        { id: "b", question: "Continue?" },
      ],
      answers: [{ stepId: "a", question: "Continue?", answer: "Yes" }],
    };
    expect(composeInteractionReply(args)).toBe(
      `Continue?: Yes\n${base.skippedQuestionsLine(["Continue?"])}`,
    );
  });
});
