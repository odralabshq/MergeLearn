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
      file('src/legacy.ts', { status: 'deleted' }),
      file('src/payments.ts'),
    ]);

    expect(risks.map((risk) => risk.category)).toEqual([
      'deleted-test',
      'deleted-production-file',
      'config-change',
      'dependency-change',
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

  it('does not flag production code when repo context has an existing nearby test', () => {
    const risks = analyzeRiskHotspots([
      file('src/billing.ts'),
    ], [
      { path: 'src/billing.ts', nearestTests: ['src/billing.test.ts'], siblingFiles: [] },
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

  it('flags large diffs from line or file volume', () => {
    const lineRisks = analyzeRiskHotspots([file('src/big.ts', { additions: 501 })]);
    const fileRisks = analyzeRiskHotspots(Array.from({ length: 20 }, (_, index) => file(`src/file${index}.ts`)));

    expect(lineRisks.map((risk) => risk.category)).toContain('large-diff');
    expect(fileRisks.map((risk) => risk.category)).toContain('large-diff');
  });

  it('uses package-manager-specific dependency checks', () => {
    const risks = analyzeRiskHotspots([
      file('package-lock.json', { language: 'json', isDependency: true }),
      file('pnpm-lock.yaml', { language: 'yaml', isDependency: true }),
      file('go.mod', { language: 'unknown', isDependency: true }),
    ]);

    expect(risks.map((risk) => risk.suggestedCheck)).toEqual([
      expect.stringContaining('go test'),
      expect.stringContaining('npm'),
      expect.stringContaining('pnpm'),
    ]);
  });
});
