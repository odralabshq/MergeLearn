import { describe, expect, it } from 'vitest';

import { createGuardReport, renderGuardMarkdown } from '../../src/core/guardReport.js';
import type { ChangeContext } from '../../src/core/types.js';

function context(): ChangeContext {
  return {
    repoPath: 'repo',
    mode: 'branch-diff',
    baseRef: 'main',
    headRef: 'HEAD',
    files: [{
      path: 'src/app.ts',
      status: 'modified',
      additions: 3,
      deletions: 1,
      language: 'typescript',
      isTest: false,
      isConfig: false,
      isDependency: false,
      isGenerated: false,
      isBinary: false,
      hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 3, additions: 3, deletions: 1 }],
    }],
    riskHotspots: [{
      level: 'medium',
      confidence: 'medium',
      category: 'prod-code-without-test',
      evidence: 'src/app.ts',
      why: 'Production code changed without a nearby test.',
      suggestedCheck: 'Add or run a targeted test.',
    }],
    blastRadiusHints: [],
    repoContext: [],
    sourceSnippets: [],
    repoTips: [],
    selfCheck: [],
    totals: { files: 1, additions: 3, deletions: 1 },
  };
}

describe('guard report', () => {
  it('generates fallback grounded questions and advisory markdown', () => {
    const report = createGuardReport(context());
    const markdown = renderGuardMarkdown(report);
    expect(report.status).toBe('questions_ready');
    expect(report.questions.length).toBeGreaterThanOrEqual(2);
    expect(report.questions.every((question) => question.evidence.length > 0)).toBe(true);
    expect(markdown).toContain('# MergeLearn Guard');
    expect(markdown).toContain('How to answer in blocking mode');
  });

  it('fails blocking mode without answers and passes with matching sufficient answers', () => {
    const first = createGuardReport(context(), { mode: 'blocking', questions: { count: 2, difficulty: 'normal', requireAnswers: true, answerPolicy: 'completion' }, blocking: { failIfNoQuestions: false, failIfAnswersMissing: true, allowShortAnswerBlocking: false, minAnswerChars: 10 }, output: { markdownReport: true, jsonReport: true, jobSummary: true } });
    expect(first.status).toBe('needs_answers');

    const body = `<!-- mergelearn:answers:start -->\nQuestion set: ${first.questionSetId}\nA1: src/app.ts changed and should be reviewed first.\nA2: A targeted test should cover the behavior.\n<!-- mergelearn:answers:end -->`;
    const second = createGuardReport(context(), { ...first, mode: 'blocking' } as never, body);
    expect(second.status).toBe('passed');
  });
});
