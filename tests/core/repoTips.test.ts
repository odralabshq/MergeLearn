import { describe, expect, it } from 'vitest';

import { generateRepoTips } from '../../src/core/repoTips.js';
import type { ChangedFile } from '../../src/core/types.js';

function file(path: string, overrides: Partial<ChangedFile> = {}): ChangedFile {
  return {
    path,
    status: 'modified',
    additions: 1,
    deletions: 0,
    language: 'typescript',
    isTest: false,
    isConfig: false,
    isDependency: false,
    isGenerated: false,
    isBinary: false,
    hunks: [],
    ...overrides,
  };
}

describe('generateRepoTips', () => {
  it('generates only evidence-backed default-safe repo tips', () => {
    const tips = generateRepoTips({
      files: [file('package.json', { isDependency: true, language: 'json' }), file('src/app.ts')],
      repoContext: [{ path: 'src/app.ts', nearestTests: ['src/app.test.ts'], siblingFiles: ['src/util.ts'] }],
      blastRadiusHints: [{
        sourcePath: 'src/app.ts',
        relatedPaths: ['src/app.test.ts'],
        reason: 'Low-confidence hint.',
        suggestedCheck: 'Run targeted tests.',
      }],
    });

    expect(tips.length).toBeGreaterThan(0);
    expect(tips.every((tip) => tip.defaultSafe)).toBe(true);
    expect(tips.every((tip) => tip.evidence.path || tip.evidence.label)).toBe(true);
    expect(tips.map((tip) => tip.category)).toContain('dependency-change');
    expect(tips.map((tip) => tip.category)).toContain('nearby-test');
  });
});
