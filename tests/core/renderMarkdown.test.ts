import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { renderMarkdownPacket } from '../../src/core/renderMarkdown.js';
import type { ChangeContext, ChangedFile } from '../../src/core/types.js';

function changedFile(path: string, overrides: Partial<ChangedFile>): ChangedFile {
  return {
    path,
    status: 'modified',
    additions: 0,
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

describe('renderMarkdownPacket', () => {
  it('matches the golden packet and does not invent files', async () => {
    const context: ChangeContext = {
      repoPath: '/repo',
      mode: 'working-tree',
      files: [
        changedFile('package.json', { additions: 3, deletions: 1, language: 'json', isDependency: true }),
        changedFile('src/app.ts', { additions: 4, deletions: 1 }),
      ],
      riskHotspots: [
        {
          level: 'medium',
          category: 'dependency-change',
          evidence: 'package.json',
          why: 'Dependency manifests can change install, build, or runtime behavior.',
          suggestedCheck: 'Use npm context: inspect manifest and matching lockfile, then run npm install/build/tests.',
        },
        {
          level: 'medium',
          category: 'prod-code-without-test',
          evidence: 'src/app.ts',
          why: 'Production code changed without a nearby changed test in this diff.',
          suggestedCheck: 'Run existing nearest tests or add focused coverage for the changed behavior.',
        },
      ],
      blastRadiusHints: [
        {
          sourcePath: 'src/app.ts',
          relatedPaths: ['src/app.test.ts'],
          reason: 'Tracked files appear to import or reference this changed module path.',
          suggestedCheck: 'Review callers for behavior assumptions and run targeted tests around the related paths.',
        },
      ],
      repoContext: [
        {
          path: 'src/app.ts',
          nearestTests: ['src/app.test.ts'],
          siblingFiles: ['src/util.ts'],
        },
      ],
      sourceSnippets: [
        {
          path: 'src/app.ts',
          startLine: 1,
          endLine: 2,
          content: 'export function app() {\n  return true;\n}',
          reason: 'Bounded context around the first changed hunk.',
        },
      ],
      totals: { files: 2, additions: 7, deletions: 2 },
    };
    const expected = await readFile(new URL('../golden/change-packet.md', import.meta.url), 'utf8');
    const packet = renderMarkdownPacket(context);

    expect(packet).toBe(expected);
    expect(packet.length).toBeLessThan(2_500);
    expect(packet).not.toContain('src/missing.ts');
  });

  it('notes when the compact review path omits additional files', () => {
    const files = Array.from({ length: 10 }, (_, index) => changedFile(`src/file${index}.ts`, {}));
    const context: ChangeContext = {
      repoPath: 'repo',
      mode: 'working-tree',
      files,
      riskHotspots: [],
      blastRadiusHints: [],
      repoContext: [],
      sourceSnippets: [],
      totals: { files: files.length, additions: 0, deletions: 0 },
    };

    const packet = renderMarkdownPacket(context);

    expect(packet).toContain('2 additional changed file(s) omitted');
    expect(packet).toContain('src/file9.ts');
  });

  it('prioritizes high-risk files in the review path', () => {
    const context: ChangeContext = {
      repoPath: 'repo',
      mode: 'working-tree',
      files: [
        changedFile('src/normal.ts', {}),
        changedFile('src/removed.ts', { status: 'deleted' }),
      ],
      riskHotspots: [
        {
          level: 'high',
          category: 'deleted-production-file',
          evidence: 'src/removed.ts',
          why: 'Deleting production files can remove expected runtime behavior.',
          suggestedCheck: 'Confirm callers were removed or migrated and coverage still exists.',
        },
      ],
      blastRadiusHints: [],
      repoContext: [],
      sourceSnippets: [],
      totals: { files: 2, additions: 0, deletions: 1 },
    };

    const packet = renderMarkdownPacket(context);

    expect(packet).toContain('1. Inspect src/removed.ts');
  });

  it('caps risk rows, escapes table cells, and handles code-fence collisions', () => {
    const risks = Array.from({ length: 9 }, (_, index) => ({
      level: 'medium' as const,
      category: 'prod-code-without-test' as const,
      evidence: index === 0 ? 'src/a|b.ts' : `src/file${index}.ts`,
      why: 'why | details',
      suggestedCheck: 'check | details',
    }));
    const context: ChangeContext = {
      repoPath: 'repo',
      mode: 'working-tree',
      files: [changedFile('src/a|b.ts', {})],
      riskHotspots: risks,
      blastRadiusHints: [],
      repoContext: [],
      sourceSnippets: [
        {
          path: 'src/a|b.ts',
          startLine: 1,
          endLine: 1,
          content: '```\ninside fence\n```',
          reason: 'Bounded context around the first changed hunk.',
        },
      ],
      totals: { files: 1, additions: 1, deletions: 0 },
    };

    const packet = renderMarkdownPacket(context);

    expect(packet).toContain('src/a\\|b.ts');
    expect(packet).toContain('1 additional hotspot(s) omitted');
    expect(packet).toContain('````');
  });
});
