import { describe, expect, it } from 'vitest';

import { generateRepoTips } from '../../src/core/repoTips.js';
import { generateSelfCheck } from '../../src/core/selfCheck.js';
import type { ChangedFile, RiskHotspot, SourceSnippet } from '../../src/core/types.js';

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

const prodRisk: RiskHotspot = {
  level: 'medium',
  confidence: 'medium',
  category: 'prod-code-without-test',
  evidence: 'src/app.ts',
  why: 'Production code changed without a nearby changed test in this diff.',
  suggestedCheck: 'Run existing nearest tests or add focused coverage.',
};

function snippet(content: string): SourceSnippet {
  return {
    path: 'src/app.ts',
    startLine: 1,
    endLine: 2,
    content,
    reason: 'Bounded context around the first changed hunk.',
  };
}

describe('structured self-check generation', () => {
  it('generates deterministic default-safe questions from risks, tips, and blast radius', () => {
    const files = [file('src/app.ts')];
    const repoContext = [{ path: 'src/app.ts', nearestTests: ['src/app.test.ts'], siblingFiles: ['src/util.ts'] }];
    const blastRadiusHints = [{
      sourcePath: 'src/app.ts',
      relatedPaths: ['src/app.test.ts'],
      reason: 'Low-confidence hint.',
      suggestedCheck: 'Run targeted tests.',
    }];
    const repoTips = generateRepoTips({ files, repoContext, blastRadiusHints });
    const questions = generateSelfCheck({ files, riskHotspots: [prodRisk], blastRadiusHints, repoContext, sourceSnippets: [], repoTips });

    expect(questions.map((question) => question.kind)).toEqual(['review-order', 'concept', 'impact', 'repo-tip']);
    expect(questions.every((question) => question.evidence.length > 0)).toBe(true);
    expect(questions.every((question) => question.privacy.containsSource === false)).toBe(true);
    expect(generateSelfCheck({ files, riskHotspots: [prodRisk], blastRadiusHints, repoContext, sourceSnippets: [], repoTips })).toEqual(questions);
  });

  it('generates snippet-derived cloze only from enabled code snippets', () => {
    const files = [file('src/app.ts')];
    const repoTips = generateRepoTips({ files, repoContext: [], blastRadiusHints: [] });
    const questions = generateSelfCheck({
      files,
      riskHotspots: [],
      blastRadiusHints: [],
      repoContext: [],
      sourceSnippets: [snippet('export function computeTotal(items) {\n  return items.length;\n}')],
      repoTips,
    });

    const cloze = questions.find((question) => question.privacy.requiresSnippetsOptIn);
    expect(cloze?.prompt).toContain('____');
    expect(cloze?.answer.value).toBe('computeTotal');
  });

  it('skips non-code snippets and prevents answer leaks in cloze prompts', () => {
    const repoTips = generateRepoTips({ files: [], repoContext: [], blastRadiusHints: [] });
    const proseQuestions = generateSelfCheck({
      files: [file('README.md', { language: 'markdown' })],
      riskHotspots: [],
      blastRadiusHints: [],
      repoContext: [],
      sourceSnippets: [{ path: 'README.md', startLine: 1, endLine: 1, content: 'Hello World!', reason: 'Bounded context.' }],
      repoTips,
    });
    expect(proseQuestions.some((question) => question.privacy.requiresSnippetsOptIn)).toBe(false);

    const codeQuestions = generateSelfCheck({
      files: [file('src/app.ts')],
      riskHotspots: [],
      blastRadiusHints: [],
      repoContext: [],
      sourceSnippets: [snippet('export function computeTotal(itemsTotal, fallbackValue) { return computeTotal + itemsTotal + fallbackValue; }')],
      repoTips,
    });
    const cloze = codeQuestions.find((question) => question.privacy.requiresSnippetsOptIn);
    expect(cloze?.answer.value).toBe('computeTotal');
    expect(cloze?.prompt).not.toContain('computeTotal');
    expect(cloze?.choices?.[0]).not.toBe('computeTotal');
  });

  it('does not leak redacted or secret-like tokens through any answer surface', () => {
    const files = [file('src/app.ts')];
    const repoTips = generateRepoTips({ files, repoContext: [], blastRadiusHints: [] });
    const questions = generateSelfCheck({
      files,
      riskHotspots: [],
      blastRadiusHints: [],
      repoContext: [],
      sourceSnippets: [snippet('const apiKey = "[REDACTED]";\nconst safePath = "/home/adam/project";\nconst safeValue = 1;\nconst ghp_abcdefghijklmnopqrstuvwxyz = safeValue;\n')],
      repoTips,
    });

    const answerSurfaces = questions.flatMap((question) => [
      question.answer.value,
      ...question.answer.acceptable,
      ...(question.choices ?? []),
    ]);
    expect(answerSurfaces.join('\n')).not.toMatch(/REDACTED|apiKey|secret|token|password|ghp_|adam/i);
  });
});

