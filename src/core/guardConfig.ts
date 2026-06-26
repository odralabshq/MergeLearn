import { readFile } from 'node:fs/promises';

export type GuardMode = 'advisory' | 'blocking';
export type AnswerPolicy = 'completion' | 'deterministic';
export type GuardDifficulty = 'easy' | 'normal' | 'hard';

export type GuardConfig = {
  mode: GuardMode;
  questions: {
    count: number;
    difficulty: GuardDifficulty;
    requireAnswers: boolean;
    answerPolicy: AnswerPolicy;
  };
  blocking: {
    failIfNoQuestions: boolean;
    failIfAnswersMissing: boolean;
    allowShortAnswerBlocking: boolean;
    minAnswerChars: number;
  };
  output: {
    markdownReport: boolean;
    jsonReport: boolean;
    jobSummary: boolean;
  };
};

export const DEFAULT_GUARD_CONFIG: GuardConfig = {
  mode: 'advisory',
  questions: {
    count: 3,
    difficulty: 'normal',
    requireAnswers: true,
    answerPolicy: 'completion',
  },
  blocking: {
    failIfNoQuestions: false,
    failIfAnswersMissing: true,
    allowShortAnswerBlocking: false,
    minAnswerChars: 20,
  },
  output: {
    markdownReport: true,
    jsonReport: true,
    jobSummary: true,
  },
};

function parseScalar(value: string): string | number | boolean {
  const trimmed = value.trim().replace(/^['"]|['"]$/g, '');
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && trimmed !== '') return numeric;
  return trimmed;
}

function setKnownValue(config: GuardConfig, keyPath: string[], value: string): void {
  const parsed = parseScalar(value);
  const key = keyPath.join('.');
  if (key === 'mode' && (parsed === 'advisory' || parsed === 'blocking')) config.mode = parsed;
  if (key === 'questions.count' && typeof parsed === 'number') config.questions.count = Math.min(5, Math.max(1, Math.trunc(parsed)));
  if (key === 'questions.difficulty' && (parsed === 'easy' || parsed === 'normal' || parsed === 'hard')) config.questions.difficulty = parsed;
  if (key === 'questions.require_answers' && typeof parsed === 'boolean') config.questions.requireAnswers = parsed;
  if (key === 'questions.answer_policy' && (parsed === 'completion' || parsed === 'deterministic')) config.questions.answerPolicy = parsed;
  if (key === 'blocking.fail_if_no_questions' && typeof parsed === 'boolean') config.blocking.failIfNoQuestions = parsed;
  if (key === 'blocking.fail_if_answers_missing' && typeof parsed === 'boolean') config.blocking.failIfAnswersMissing = parsed;
  if (key === 'blocking.allow_short_answer_blocking' && typeof parsed === 'boolean') config.blocking.allowShortAnswerBlocking = parsed;
  if (key === 'blocking.min_answer_chars' && typeof parsed === 'number') config.blocking.minAnswerChars = Math.max(1, Math.trunc(parsed));
  if (key === 'output.markdown_report' && typeof parsed === 'boolean') config.output.markdownReport = parsed;
  if (key === 'output.json_report' && typeof parsed === 'boolean') config.output.jsonReport = parsed;
  if (key === 'output.job_summary' && typeof parsed === 'boolean') config.output.jobSummary = parsed;
}

export function mergeGuardConfig(overrides: Partial<GuardConfig> = {}): GuardConfig {
  return {
    ...DEFAULT_GUARD_CONFIG,
    ...overrides,
    questions: { ...DEFAULT_GUARD_CONFIG.questions, ...overrides.questions },
    blocking: { ...DEFAULT_GUARD_CONFIG.blocking, ...overrides.blocking },
    output: { ...DEFAULT_GUARD_CONFIG.output, ...overrides.output },
  };
}

export function parseGuardConfigText(text: string): GuardConfig {
  const config = mergeGuardConfig();
  const stack: Array<{ indent: number; key: string }> = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const withoutComment = rawLine.replace(/\s+#.*$/, '');
    if (!withoutComment.trim()) continue;
    const match = withoutComment.match(/^(\s*)([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) continue;
    const indent = match[1]?.length ?? 0;
    const key = (match[2] ?? '').trim();
    const value = (match[3] ?? '').trim();
    while (stack.length > 0 && stack[stack.length - 1]!.indent >= indent) stack.pop();
    if (!value) {
      stack.push({ indent, key });
      continue;
    }
    setKnownValue(config, [...stack.map((item) => item.key), key], value);
  }
  return config;
}

export async function loadGuardConfig(configPath?: string): Promise<GuardConfig> {
  if (!configPath) return mergeGuardConfig();
  try {
    return parseGuardConfigText(await readFile(configPath, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return mergeGuardConfig();
    throw error;
  }
}
