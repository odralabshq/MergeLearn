import { describe, expect, it } from 'vitest';

import { parseGuardConfigText } from '../../src/core/guardConfig.js';

describe('guard config', () => {
  it('loads nested YAML-like config values with safe defaults', () => {
    const config = parseGuardConfigText(`
version: 1
mode: blocking
questions:
  count: 4
  difficulty: hard
  require_answers: true
  answer_policy: completion
blocking:
  fail_if_no_questions: true
  allow_short_answer_blocking: false
  min_answer_chars: 32
output:
  job_summary: false
`);

    expect(config.mode).toBe('blocking');
    expect(config.questions.count).toBe(4);
    expect(config.questions.difficulty).toBe('hard');
    expect(config.blocking.failIfNoQuestions).toBe(true);
    expect(config.blocking.minAnswerChars).toBe(32);
    expect(config.output.jobSummary).toBe(false);
  });

  it('clamps question count to five', () => {
    const config = parseGuardConfigText('questions:\n  count: 99\n');
    expect(config.questions.count).toBe(5);
  });
});
