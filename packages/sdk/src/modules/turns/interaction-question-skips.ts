/** Completion walks every step; a question without a final answer was skipped. */
export function skippedQuestionNames(args: {
  questionSteps: { id: string; question: string }[];
  answers: { stepId: string }[];
}): string[] {
  const answered = new Set(args.answers.map((answer) => answer.stepId));
  return args.questionSteps
    .filter((step) => !answered.has(step.id))
    .map((step) => step.question);
}
