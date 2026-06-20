import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { describe, expect, it } from 'vitest';

import { analyzeBlastRadius } from '../../src/core/blastRadius.js';
import type { ChangedFile } from '../../src/core/types.js';

const execFileAsync = promisify(execFile);

async function git(repo: string, args: string[]): Promise<void> {
  await execFileAsync('git', args, { cwd: repo, encoding: 'utf8' });
}

async function write(repo: string, filePath: string, content: string): Promise<void> {
  const fullPath = path.join(repo, filePath);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, content);
}

function changedFile(filePath: string): ChangedFile {
  return {
    path: filePath,
    status: 'modified',
    additions: 1,
    deletions: 0,
    isBinary: false,
    language: 'typescript',
    isTest: false,
    isConfig: false,
    isDependency: false,
    isGenerated: false,
    hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, additions: 1, deletions: 0 }],
  };
}

describe('analyzeBlastRadius', () => {
  it('matches module-like literals without matching arbitrary substrings', async () => {
    const repo = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-blast-'));
    await git(repo, ['init', '-b', 'main']);
    await write(repo, 'src/app.ts', 'export const app = true;\n');
    await write(repo, 'src/caller.ts', "import { app } from './app';\n");
    await write(repo, 'src/noise.ts', "const label = 'happy mapper application';\n");
    await git(repo, ['add', '.']);
    await git(repo, ['commit', '-m', 'initial']);

    const hints = await analyzeBlastRadius(repo, [changedFile('src/app.ts')]);

    expect(hints).toHaveLength(1);
    expect(hints[0]?.relatedPaths).toContain('src/caller.ts');
    expect(hints[0]?.relatedPaths).not.toContain('src/noise.ts');
    expect(hints[0]?.reason).toContain('Low-confidence');
  });
});
