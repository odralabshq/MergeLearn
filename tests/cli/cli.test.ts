import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);

async function git(repo: string, args: string[]): Promise<void> {
  await execFileAsync('git', args, { cwd: repo, encoding: 'utf8' });
}

async function write(repo: string, filePath: string, content: string): Promise<void> {
  const fullPath = path.join(repo, filePath);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, content);
}

async function createRepo(): Promise<string> {
  const repo = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-cli-'));
  await git(repo, ['init', '-b', 'main']);
  await git(repo, ['config', 'user.email', 'test@example.com']);
  await git(repo, ['config', 'user.name', 'MergeLearn Test']);
  await write(repo, 'src/app.ts', 'export const value = 1;\n');
  await git(repo, ['add', '.']);
  await git(repo, ['commit', '-m', 'initial']);
  await write(repo, 'src/app.ts', 'export const value = 2;\n');
  return repo;
}

describe('mergelearn CLI', () => {
  it('writes analysis output to a requested file', async () => {
    const repo = await createRepo();
    const outputPath = path.join(repo, 'reports', 'packet.md');
    const { stdout } = await execFileAsync(
      path.join(process.cwd(), 'node_modules/.bin/tsx'),
      ['src/cli.ts', 'analyze', '--repo', repo, '--output', outputPath],
      { cwd: process.cwd(), encoding: 'utf8' },
    );
    const packet = await readFile(outputPath, 'utf8');

    expect(stdout).toContain(outputPath);
    expect(packet).toContain('# Change Understanding Packet');
    expect(packet).toContain('src/app.ts');
  });

  it('passes snippet limits through CLI flags', async () => {
    const repo = await createRepo();
    await write(repo, 'src/other.ts', 'export const a = 1;\nexport const b = 2;\nexport const c = 3;\nexport const d = 4;\n');
    const { stdout } = await execFileAsync(
      path.join(process.cwd(), 'node_modules/.bin/tsx'),
      [
        'src/cli.ts',
        'analyze',
        '--repo', repo,
        '--format', 'json',
        '--snippets',
        '--max-snippets', '1',
        '--max-snippet-lines', '2',
      ],
      { cwd: process.cwd(), encoding: 'utf8' },
    );
    const context = JSON.parse(stdout) as { sourceSnippets: Array<{ content: string }>; selfCheck: Array<{ prompt: string }>; repoTips: unknown[] };

    expect(context.sourceSnippets).toHaveLength(1);
    expect(context.sourceSnippets[0]?.content.split('\n').length).toBeLessThanOrEqual(2);
    expect(context.selfCheck.some((question) => question.prompt.includes('____'))).toBe(true);
    expect(Array.isArray(context.repoTips)).toBe(true);
  });
});
