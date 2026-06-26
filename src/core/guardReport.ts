import { createHash } from 'node:crypto';

import { parseGuardAnswers, renderAnswerTemplate, type ParsedGuardAnswers } from './guardAnswers.js';
import { type GuardConfig, mergeGuardConfig } from './guardConfig.js';
import type { ChangeContext, EvidencePointer, SelfCheckQuestion } from './types.js';

export type GuardQuestion = {
  id: string;
  ordinal: number;
  category: string;
  difficulty: 'easy' | 'normal' | 'hard';
  prompt: string;
  expectedFocus: string[];
  rationale: string;
  evidence: EvidencePointer[];
  blockingEligible: boolean;
};

export type GuardStatus = 'questions_ready' | 'needs_answers' | 'passed' | 'no_questions';

export type GuardReport = {
  version: 1;
  mode: 'advisory' | 'blocking';
  status: GuardStatus;
  questionSetId: string;
  risk: { level: 'low' | 'medium' | 'high'; score: number; tags: string[] };
  diff: { base?: string; head?: string; filesChanged: number; additions: number; deletions: number };
  questions: GuardQuestion[];
  answerEvaluation?: AnswerEvaluation;
};

export type AnswerEvaluation = {
  present: boolean;
  questionSetMatches: boolean;
  accepted: boolean;
  missing: string[];
  tooShort: string[];
  notes: string[];
};

const DIFFICULTY_MAP: Record<SelfCheckQuestion['difficulty'], GuardQuestion['difficulty']> = {
  easy: 'easy',
  medium: 'normal',
  hard: 'hard',
};

function riskScore(context: ChangeContext): number {
  return context.riskHotspots.reduce((sum, risk) => sum + (risk.level === 'high' ? 3 : risk.level === 'medium' ? 2 : 1), 0);
}

function riskLevel(score: number): 'low' | 'medium' | 'high' {
  if (score >= 5) return 'high';
  if (score >= 2) return 'medium';
  return 'low';
}

function stableHash(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 8);
}

function questionHashSeed(context: ChangeContext): unknown {
  return {
    base: context.baseRef,
    head: context.headRef,
    files: context.files.map((file) => [file.path, file.status, file.additions, file.deletions, file.hunks]),
    risks: context.riskHotspots.map((risk) => [risk.category, risk.evidence]),
    questions: context.selfCheck.map((question) => [question.id, question.prompt]),
  };
}

function expectedFocus(question: SelfCheckQuestion): string[] {
  const values = [question.answer.value, ...question.answer.acceptable]
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (values.length > 0 && question.grading.mode !== 'manual-review') return values;
  if (question.tags.includes('tests')) return ['test file or behavior', 'changed runtime path'];
  if (question.tags.includes('risk')) return ['risky file', 'why it matters'];
  return ['changed evidence', 'review implication'];
}

function convertSelfCheck(question: SelfCheckQuestion, ordinal: number): GuardQuestion {
  return {
    id: `q_${stableHash([question.id, question.prompt])}`,
    ordinal,
    category: question.tags[0] ?? question.kind,
    difficulty: DIFFICULTY_MAP[question.difficulty],
    prompt: question.prompt,
    expectedFocus: expectedFocus(question),
    rationale: question.grading.rationale ?? 'Answer from the cited diff evidence and nearby repository context.',
    evidence: question.evidence,
    blockingEligible: true,
  };
}

function fallbackQuestions(context: ChangeContext): GuardQuestion[] {
  const runtimeFiles = context.files.filter((file) => !file.isTest && !file.isConfig && !file.isDependency && !file.isGenerated && !file.isBinary);
  const testFiles = context.files.filter((file) => file.isTest);
  const questions: GuardQuestion[] = [];
  if (runtimeFiles.length > 0) {
    questions.push({
      id: `q_${stableHash(['runtime-files', runtimeFiles.map((file) => file.path)])}`,
      ordinal: 1,
      category: 'diff',
      difficulty: 'easy',
      prompt: 'Which runtime files changed in this PR, and which one should be reviewed first?',
      expectedFocus: runtimeFiles.slice(0, 3).map((file) => file.path),
      rationale: 'The answer should name changed runtime files instead of only summarizing the PR broadly.',
      evidence: runtimeFiles.slice(0, 3).map((file) => ({ kind: 'file', id: `file:${file.path}`, path: file.path })),
      blockingEligible: true,
    });
  }
  questions.push({
    id: `q_${stableHash(['tests', context.files.map((file) => file.path)])}`,
    ordinal: questions.length + 1,
    category: 'tests',
    difficulty: 'normal',
    prompt: testFiles.length > 0 ? 'Which changed test gives confidence in this PR, and what behavior does it cover?' : 'No test file changed in this PR. What behavior should be tested or manually verified before merge?',
    expectedFocus: testFiles.length > 0 ? testFiles.slice(0, 3).map((file) => file.path) : ['behavior to test', 'changed runtime path'],
    rationale: 'The answer should connect verification to a changed behavior.',
    evidence: (testFiles.length > 0 ? testFiles : context.files).slice(0, 3).map((file) => ({ kind: 'file', id: `file:${file.path}`, path: file.path })),
    blockingEligible: true,
  });
  return questions.filter((question) => question.evidence.length > 0);
}

export function buildGuardQuestions(context: ChangeContext, config: GuardConfig = mergeGuardConfig()): GuardQuestion[] {
  const converted = context.selfCheck.map((question, index) => convertSelfCheck(question, index + 1));
  const merged = [...converted, ...fallbackQuestions(context)];
  const seen = new Set<string>();
  return merged.filter((question) => {
    const key = `${question.prompt}:${question.evidence.map((item) => item.path ?? item.id).join(',')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, Math.min(5, Math.max(1, config.questions.count))).map((question, index) => ({ ...question, ordinal: index + 1 }));
}

export function evaluateGuardAnswers(report: Omit<GuardReport, 'answerEvaluation' | 'status'>, parsed: ParsedGuardAnswers, config: GuardConfig): AnswerEvaluation {
  const missing: string[] = [];
  const tooShort: string[] = [];
  const questionSetMatches = parsed.questionSetId === report.questionSetId;
  for (const question of report.questions) {
    const answer = parsed.answers.get(String(question.ordinal)) ?? parsed.answers.get(question.id) ?? '';
    if (!answer.trim()) missing.push(`Q${question.ordinal}`);
    if (!config.blocking.allowShortAnswerBlocking && answer.trim() && answer.trim().length < config.blocking.minAnswerChars) tooShort.push(`Q${question.ordinal}`);
  }
  const notes: string[] = [];
  if (!parsed.present) notes.push('No MergeLearn answer block was found in the PR body.');
  if (parsed.present && !questionSetMatches) notes.push('Question set ID is missing or does not match the current diff.');
  if (tooShort.length > 0) notes.push(`Some answers are shorter than ${config.blocking.minAnswerChars} characters.`);
  return {
    present: parsed.present,
    questionSetMatches,
    accepted: parsed.present && questionSetMatches && missing.length === 0 && tooShort.length === 0,
    missing,
    tooShort,
    notes,
  };
}

export function createGuardReport(context: ChangeContext, configInput: GuardConfig = mergeGuardConfig(), prBody = ''): GuardReport {
  const config = mergeGuardConfig(configInput);
  const questions = buildGuardQuestions(context, config);
  const score = riskScore(context);
  const base = {
    version: 1 as const,
    mode: config.mode,
    questionSetId: `mlq_${stableHash(questionHashSeed(context))}`,
    risk: { level: riskLevel(score), score, tags: [...new Set(context.riskHotspots.map((risk) => risk.category))] },
    diff: { base: context.baseRef, head: context.headRef, filesChanged: context.totals.files, additions: context.totals.additions, deletions: context.totals.deletions },
    questions,
  };
  if (questions.length === 0) return { ...base, status: 'no_questions' };
  if (config.mode === 'advisory') return { ...base, status: 'questions_ready' };
  const answerEvaluation = evaluateGuardAnswers(base, parseGuardAnswers(prBody), config);
  return { ...base, status: answerEvaluation.accepted ? 'passed' : 'needs_answers', answerEvaluation };
}

export function renderGuardMarkdown(report: GuardReport): string {
  const lines = [
    '# MergeLearn Guard',
    '',
    `Status: ${report.status}`,
    `Mode: ${report.mode}`,
    `Risk: ${report.risk.level} (score ${report.risk.score})`,
    `Question set: ${report.questionSetId}`,
    '',
    '## What changed',
    '',
    `- ${report.diff.filesChanged} files changed`,
    `- ${report.diff.additions} additions / ${report.diff.deletions} deletions`,
    `- Risk tags: ${report.risk.tags.length > 0 ? report.risk.tags.map((tag) => `\`${tag}\``).join(', ') : 'none detected'}`,
    '',
    '## Understanding questions',
    '',
  ];
  if (report.questions.length === 0) lines.push('No grounded questions were generated for this diff.', '');
  for (const question of report.questions) {
    lines.push(`### Q${question.ordinal} — ${question.category} / ${question.difficulty}`);
    lines.push(question.prompt, '');
    lines.push('Evidence:');
    for (const evidence of question.evidence) lines.push(`- ${evidence.path ? `\`${evidence.path}${evidence.startLine ? `:${evidence.startLine}` : ''}\`` : evidence.id}${evidence.label ? ` — ${evidence.label}` : ''}`);
    lines.push('', 'Expected focus:');
    for (const focus of question.expectedFocus) lines.push(`- ${focus}`);
    lines.push('');
  }
  if (report.answerEvaluation) {
    lines.push('## Answer check', '');
    lines.push(`- Answer block present: ${report.answerEvaluation.present ? 'yes' : 'no'}`);
    lines.push(`- Question set matches: ${report.answerEvaluation.questionSetMatches ? 'yes' : 'no'}`);
    if (report.answerEvaluation.missing.length > 0) lines.push(`- Missing answers: ${report.answerEvaluation.missing.join(', ')}`);
    if (report.answerEvaluation.tooShort.length > 0) lines.push(`- Too-short answers: ${report.answerEvaluation.tooShort.join(', ')}`);
    for (const note of report.answerEvaluation.notes) lines.push(`- ${note}`);
    lines.push('');
  }
  lines.push('## How to answer in blocking mode', '');
  lines.push('Add this section to the PR body and rerun the check:', '');
  lines.push('```md');
  lines.push(renderAnswerTemplate(report.questionSetId, report.questions).trimEnd());
  lines.push('```', '');
  lines.push('MergeLearn Guard checks that a human supplied answers. It does not prove true understanding or replace code review.');
  return `${lines.join('\n')}\n`;
}
