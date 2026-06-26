import { describe, expect, it } from 'vitest';

import { parseGuardAnswers, renderAnswerTemplate } from '../../src/core/guardAnswers.js';

describe('guard PR-body answers', () => {
  it('parses question set and numbered answers from marked PR body section', () => {
    const parsed = parseGuardAnswers(`Intro
<!-- mergelearn:answers:start -->
### MergeLearn Answers
Question set: mlq_1234abcd
Q1: What changed?
A1: The runtime function changed and its behavior should be checked.
Q2: What proves it?
A2: A targeted unit test and manual smoke check.
<!-- mergelearn:answers:end -->
Footer`);

    expect(parsed.present).toBe(true);
    expect(parsed.questionSetId).toBe('mlq_1234abcd');
    expect(parsed.answers.get('1')).toContain('runtime function');
    expect(parsed.answers.get('2')).toContain('targeted unit test');
  });

  it('renders an answer template with stable markers', () => {
    const template = renderAnswerTemplate('mlq_test', [{ id: 'q_one', prompt: 'Which file changed?' }]);
    expect(template).toContain('mergelearn:answers:start');
    expect(template).toContain('Question set: mlq_test');
    expect(template).toContain('Q1: Which file changed?');
    expect(template).toContain('A1:');
  });
});
