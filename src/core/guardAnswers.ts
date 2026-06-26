export const ANSWERS_START = '<!-- mergelearn:answers:start -->';
export const ANSWERS_END = '<!-- mergelearn:answers:end -->';

export type ParsedGuardAnswers = {
  present: boolean;
  questionSetId?: string;
  answers: Map<string, string>;
  rawSection?: string;
};

export function parseGuardAnswers(markdown: string): ParsedGuardAnswers {
  const start = markdown.indexOf(ANSWERS_START);
  const end = markdown.indexOf(ANSWERS_END);
  if (start < 0 || end < 0 || end <= start) return { present: false, answers: new Map() };
  const rawSection = markdown.slice(start + ANSWERS_START.length, end).trim();
  const questionSetId = rawSection.match(/Question\s+set:\s*([A-Za-z0-9_-]+)/i)?.[1];
  const answers = new Map<string, string>();
  const answerPattern = /^\s*A(?:nswer)?\s*([0-9]+|[A-Za-z0-9:_-]+)\s*:\s*(.*)$/gim;
  const matches = [...rawSection.matchAll(answerPattern)];
  for (const [index, match] of matches.entries()) {
    const key = match[1] ?? String(index + 1);
    const valueStart = (match.index ?? 0) + match[0].length;
    const nextStart = matches[index + 1]?.index ?? rawSection.length;
    const firstLine = match[2] ?? '';
    const continuation = rawSection.slice(valueStart, nextStart).trim();
    const value = [firstLine, continuation].filter(Boolean).join('\n').trim();
    answers.set(key, value);
  }
  return { present: true, questionSetId, answers, rawSection };
}

export function renderAnswerTemplate(questionSetId: string, questions: Array<{ id: string; prompt: string }>): string {
  const lines = [
    ANSWERS_START,
    '',
    '### MergeLearn Answers',
    '',
    `Question set: ${questionSetId}`,
    '',
  ];
  questions.forEach((question, index) => {
    lines.push(`Q${index + 1}: ${question.prompt}`);
    lines.push(`A${index + 1}: `);
    lines.push('');
  });
  lines.push(ANSWERS_END);
  return `${lines.join('\n')}\n`;
}
