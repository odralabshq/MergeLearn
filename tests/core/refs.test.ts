import { describe, expect, it } from 'vitest';

import { validateGitRef } from '../../src/core/refs.js';

describe('validateGitRef', () => {
  it('allows ordinary local branch and tag names', () => {
    expect(validateGitRef('main')).toBe('main');
    expect(validateGitRef('feature/safe-name_1.2.3')).toBe('feature/safe-name_1.2.3');
  });

  it.each([
    '--upload-pack=sh',
    '-main',
    '../main',
    'main..feature',
    'feature@{1}',
    'feature//name',
    'feature.lock',
    'feature.',
    'space branch',
  ])('rejects unsafe ref %s', (ref) => {
    expect(() => validateGitRef(ref)).toThrow(/Unsafe ref/);
  });
});
