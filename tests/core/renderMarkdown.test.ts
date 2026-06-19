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
      totals: { files: 2, additions: 7, deletions: 2 },
    };
    const expected = await readFile(new URL('../golden/change-packet.md', import.meta.url), 'utf8');
    const packet = renderMarkdownPacket(context);

    expect(packet).toBe(expected);
    expect(packet.length).toBeLessThan(2_500);
    expect(packet).not.toContain('src/missing.ts');
  });
});
