import { describe, expect, it } from 'vitest';

import { analyzeRiskHotspots } from '../../src/core/risk.js';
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

describe('analyzeRiskHotspots', () => {
  it('flags high-precision risk categories with evidence', () => {
    const risks = analyzeRiskHotspots([
      file('package.json', { language: 'json', isDependency: true }),
      file('.env.example', { language: 'text', isConfig: true }),
      file('src/auth.test.ts', { isTest: true, status: 'deleted' }),
      file('src/payments.ts'),
    ]);

    expect(risks.map((risk) => risk.category)).toEqual([
      'dependency-change',
      'config-change',
      'deleted-test',
      'prod-code-without-test',
    ]);
    expect(risks.every((risk) => risk.evidence && risk.suggestedCheck)).toBe(true);
  });

  it('does not flag production code when a nearby test changes', () => {
    const risks = analyzeRiskHotspots([
      file('src/billing.ts'),
      file('src/billing.test.ts', { isTest: true }),
    ]);

    expect(risks.map((risk) => risk.category)).not.toContain('prod-code-without-test');
  });

  it('does not suppress prod-code risk for unrelated substring test names', () => {
    const risks = analyzeRiskHotspots([
      file('src/u.ts'),
      file('src/utils.test.ts', { isTest: true }),
      file('src/a.ts'),
      file('src/payments.test.ts', { isTest: true }),
    ]);

    expect(risks.filter((risk) => risk.category === 'prod-code-without-test')).toHaveLength(2);
  });
});
