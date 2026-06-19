import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { describe, expect, it } from 'vitest';

import { collectChangeContext } from '../../src/core/diffCollector.js';

const execFileAsync = promisify(execFile);

async function git(repo: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd: repo,
    encoding: 'utf8',
  });
  return stdout;
}

async function write(repo: string, filePath: string, content: string): Promise<void> {
  const fullPath = path.join(repo, filePath);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, content);
}

async function createRepo(): Promise<string> {
  const repo = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-'));
  await git(repo, ['init', '-b', 'main']);
  await git(repo, ['config', 'user.email', 'test@example.com']);
  await git(repo, ['config', 'user.name', 'MergeLearn Test']);
  await write(repo, 'package.json', '{"scripts":{"test":"vitest"}}\n');
  await write(repo, 'src/handler.ts', 'export function handler() {\n  return "ok";\n}\n');
  await write(repo, 'src/handler.test.ts', 'import { handler } from "./handler";\nhandler();\n');
  await git(repo, ['add', '.']);
  await git(repo, ['commit', '-m', 'initial']);
  return repo;
}

describe('collectChangeContext', () => {
  it('collects working-tree changes with file classification', async () => {
    const repo = await createRepo();
    await write(repo, 'src/handler.ts', 'export function handler() {\n  return "changed";\n}\n');
    await write(repo, 'src/newUtil.ts', 'export const value = 42;\n');
    await write(repo, '.env.example', 'TOKEN=super-secret-value\n');

    const context = await collectChangeContext({ repoPath: repo, includeRawDiff: true });
    const byPath = new Map(context.files.map((file) => [file.path, file]));

    expect(context.mode).toBe('working-tree');
    expect(byPath.get('src/handler.ts')?.status).toBe('modified');
    expect(byPath.get('src/handler.ts')?.language).toBe('typescript');
    expect(byPath.get('src/newUtil.ts')?.status).toBe('added');
    expect(byPath.get('.env.example')?.isConfig).toBe(true);
    expect(context.rawDiff).toContain('TOKEN=[REDACTED]');
    expect(context.rawDiff).not.toContain('super-secret-value');
    expect(context.riskHotspots.map((risk) => risk.category)).toEqual([
      'config-change',
      'prod-code-without-test',
      'prod-code-without-test',
    ]);
    expect(context.totals.files).toBe(3);
  });

  it('collects branch diffs with rename information', async () => {
    const repo = await createRepo();
    await git(repo, ['checkout', '-b', 'feature/rename-handler']);
    await mkdir(path.join(repo, 'src/routes'), { recursive: true });
    await git(repo, ['mv', 'src/handler.ts', 'src/routes/handler.ts']);
    await write(repo, 'src/routes/handler.ts', 'export function handler() {\n  return "feature";\n}\n');
    await git(repo, ['add', '.']);
    await git(repo, ['commit', '-m', 'rename handler']);

    const context = await collectChangeContext({ repoPath: repo, baseRef: 'main' });
    const renamed = context.files.find((file) => file.path === 'src/routes/handler.ts');

    expect(context.mode).toBe('branch-diff');
    expect(context.baseRef).toBe('main');
    expect(renamed?.status).toBe('renamed');
    expect(renamed?.oldPath).toBe('src/handler.ts');
    expect(renamed?.additions).toBeGreaterThan(0);
  });

  it('rejects unsafe branch diff refs before invoking git', async () => {
    const repo = await createRepo();
    await expect(
      collectChangeContext({ repoPath: repo, baseRef: '--upload-pack=sh' }),
    ).rejects.toThrow(/Unsafe base ref/);
  });

  it('returns an empty context for a clean working tree', async () => {
    const repo = await createRepo();

    const context = await collectChangeContext({ repoPath: repo });

    expect(context.mode).toBe('working-tree');
    expect(context.files).toEqual([]);
    expect(context.totals).toEqual({ files: 0, additions: 0, deletions: 0 });
  });

  it('handles repositories without a HEAD commit', async () => {
    const repo = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-no-head-'));
    await git(repo, ['init', '-b', 'main']);
    await write(repo, 'README.md', '# No HEAD yet\n');

    const context = await collectChangeContext({ repoPath: repo });

    expect(context.files[0]?.path).toBe('README.md');
    expect(context.files[0]?.status).toBe('added');
    expect(context.totals.files).toBe(1);
    expect(context.totals.additions).toBe(1);
  });
});
