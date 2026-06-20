import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, symlink, writeFile } from 'node:fs/promises';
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
    await write(repo, 'src/handler.ts', 'export function handler() {\n  const apiKey = "super-secret-value";\n  return apiKey;\n}\n');
    await write(repo, 'src/newUtil.ts', 'export const value = 42;\n');
    await write(repo, '.env.example', 'TOKEN=super-secret-value\n');

    const context = await collectChangeContext({ repoPath: repo, includeRawDiff: true, includeSnippets: true });
    const byPath = new Map(context.files.map((file) => [file.path, file]));

    expect(context.mode).toBe('working-tree');
    expect(context.repoPath).toBe(path.basename(repo));
    expect(path.isAbsolute(context.repoPath)).toBe(false);
    expect(byPath.get('src/handler.ts')?.status).toBe('modified');
    expect(byPath.get('src/handler.ts')?.language).toBe('typescript');
    expect(byPath.get('src/newUtil.ts')?.status).toBe('added');
    expect(byPath.get('.env.example')?.isConfig).toBe(true);
    expect(context.rawDiff).toContain('TOKEN=[REDACTED]');
    expect(context.rawDiff).not.toContain('super-secret-value');
    expect(context.files.flatMap((file) => file.hunks).every((hunk) => hunk.context === undefined)).toBe(true);
    const handlerSnippet = context.sourceSnippets.find((snippet) => snippet.path === 'src/handler.ts');
    expect(handlerSnippet?.content).toContain('[REDACTED]');
    expect(handlerSnippet?.content).not.toContain('super-secret-value');
    expect(context.riskHotspots.map((risk) => risk.category)).toEqual([
      'config-change',
      'prod-code-without-test',
    ]);
    expect(context.blastRadiusHints.some((hint) => {
      return hint.sourcePath === 'src/handler.ts' && hint.relatedPaths.includes('src/handler.test.ts');
    })).toBe(true);
    expect(context.repoContext.some((summary) => {
      return summary.path === 'src/handler.ts' && summary.nearestTests.includes('src/handler.test.ts');
    })).toBe(true);
    expect(context.repoTips.length).toBeGreaterThan(0);
    expect(context.selfCheck.length).toBeGreaterThan(0);
    expect(context.selfCheck.some((question) => question.privacy.requiresSnippetsOptIn)).toBe(true);
    expect(JSON.stringify(context.selfCheck)).not.toContain('super-secret-value');
    expect(context.totals.files).toBe(3);
  });

  it('does not snippet tracked symlinks that resolve outside the repo', async () => {
    const repo = await createRepo();
    const outside = path.join(await mkdtemp(path.join(os.tmpdir(), 'mergelearn-outside-')), 'secret.ts');
    await writeFile(outside, 'export const token = "outside-secret";\n');
    await symlink(outside, path.join(repo, 'src/leak.ts'));

    const context = await collectChangeContext({ repoPath: repo, includeSnippets: true });

    expect(context.files.some((file) => file.path === 'src/leak.ts')).toBe(true);
    expect(context.sourceSnippets.some((snippet) => snippet.path === 'src/leak.ts')).toBe(false);
  });

  it('honors requested snippet count and line limits', async () => {
    const repo = await createRepo();
    for (const name of ['one', 'two', 'three']) {
      await write(repo, `src/${name}.ts`, 'export const a = 1;\nexport const b = 2;\nexport const c = 3;\nexport const d = 4;\n');
    }

    const context = await collectChangeContext({
      repoPath: repo,
      includeSnippets: true,
      maxSnippets: 2,
      maxSnippetLines: 3,
    });

    expect(context.sourceSnippets).toHaveLength(2);
    for (const snippet of context.sourceSnippets) {
      expect(snippet.content.split('\n').length).toBeLessThanOrEqual(3);
    }
  });

  it('collects branch diffs with rename information', async () => {
    const repo = await createRepo();
    await git(repo, ['checkout', '-b', 'feature/rename-handler']);
    await mkdir(path.join(repo, 'src/routes'), { recursive: true });
    await git(repo, ['mv', 'src/handler.ts', 'src/routes/handler.ts']);
    await write(repo, 'src/routes/handler.ts', 'export function handler() {\n  return "feature";\n}\n');
    await git(repo, ['add', '.']);
    await git(repo, ['commit', '-m', 'rename handler']);

    const context = await collectChangeContext({ repoPath: repo, baseRef: 'main', includeSnippets: true });
    const renamed = context.files.find((file) => file.path === 'src/routes/handler.ts');

    expect(context.mode).toBe('branch-diff');
    expect(context.baseRef).toBe('main');
    expect(renamed?.status).toBe('renamed');
    expect(renamed?.oldPath).toBe('src/handler.ts');
    expect(renamed?.additions).toBeGreaterThan(0);
    expect(context.sourceSnippets[0]?.path).toBe('src/routes/handler.ts');
    expect(context.sourceSnippets[0]?.content).toContain('feature');
    expect(context.selfCheck.length).toBeGreaterThan(0);
    expect(Array.isArray(context.repoTips)).toBe(true);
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

  it('detects modified binary files without line-count noise', async () => {
    const repo = await createRepo();
    await mkdir(path.join(repo, 'assets'), { recursive: true });
    await writeFile(path.join(repo, 'assets/blob.bin'), Buffer.from([0, 1, 2]));
    await git(repo, ['add', '.']);
    await git(repo, ['commit', '-m', 'add binary']);
    await writeFile(path.join(repo, 'assets/blob.bin'), Buffer.from([0, 1, 3]));

    const context = await collectChangeContext({ repoPath: repo });
    const binary = context.files.find((file) => file.path === 'assets/blob.bin');

    expect(binary?.isBinary).toBe(true);
    expect(binary?.additions).toBe(0);
    expect(binary?.deletions).toBe(0);
  });

  it('handles CRLF-only edits deterministically', async () => {
    const repo = await createRepo();
    await write(repo, 'src/windows.ts', 'export const value = 1;\n');
    await git(repo, ['add', '.']);
    await git(repo, ['commit', '-m', 'add windows file']);
    await write(repo, 'src/windows.ts', 'export const value = 1;\r\nexport const crlf = true;\r\n');

    const context = await collectChangeContext({ repoPath: repo });
    const file = context.files.find((item) => item.path === 'src/windows.ts');

    expect(file?.status).toBe('modified');
    expect(file?.language).toBe('typescript');
    expect(file?.additions).toBeGreaterThan(0);
  });

  it('keeps untracked files even when their path appears in another diff body', async () => {
    const repo = await createRepo();
    await write(repo, 'src/handler.ts', 'export const note = "src/newUtil.ts";\n');
    await write(repo, 'src/newUtil.ts', 'export const value = 1;\n');

    const context = await collectChangeContext({ repoPath: repo });
    const paths = context.files.map((file) => file.path);

    expect(paths).toContain('src/handler.ts');
    expect(paths).toContain('src/newUtil.ts');
  });

  it('works from a detached HEAD checkout', async () => {
    const repo = await createRepo();
    await git(repo, ['checkout', '--detach']);
    await write(repo, 'src/handler.ts', 'export function handler() {\n  return "detached";\n}\n');

    const context = await collectChangeContext({ repoPath: repo });

    expect(context.currentBranch).toBeUndefined();
    expect(context.files[0]?.path).toBe('src/handler.ts');
    expect(context.files[0]?.status).toBe('modified');
  });

  it('rejects repo paths outside configured allowed roots', async () => {
    const repo = await createRepo();
    const previous = process.env.MERGELEARN_ALLOWED_ROOTS;
    const allowedRoot = path.join(repo, 'allowed-only');
    await mkdir(allowedRoot, { recursive: true });
    process.env.MERGELEARN_ALLOWED_ROOTS = allowedRoot;
    try {
      await expect(collectChangeContext({ repoPath: repo })).rejects.toThrow(/outside allowed roots/);
    } finally {
      if (previous === undefined) {
        delete process.env.MERGELEARN_ALLOWED_ROOTS;
      } else {
        process.env.MERGELEARN_ALLOWED_ROOTS = previous;
      }
    }
  });

  it('reports submodule pointer changes without expanding the submodule diff', async () => {
    const child = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-submodule-child-'));
    await git(child, ['init', '-b', 'main']);
    await git(child, ['config', 'user.email', 'test@example.com']);
    await git(child, ['config', 'user.name', 'MergeLearn Test']);
    await write(child, 'README.md', 'submodule v1\n');
    await git(child, ['add', '.']);
    await git(child, ['commit', '-m', 'initial']);

    const repo = await createRepo();
    await git(repo, ['-c', 'protocol.file.allow=always', 'submodule', 'add', child, 'vendor/lib']);
    await git(repo, ['add', '.']);
    await git(repo, ['commit', '-m', 'add submodule']);
    const checkout = path.join(repo, 'vendor/lib');
    await write(checkout, 'README.md', 'submodule v2\n');
    await git(checkout, ['commit', '-am', 'update submodule']);

    const context = await collectChangeContext({ repoPath: repo });
    const submodule = context.files.find((file) => file.path === 'vendor/lib');

    expect(submodule?.status).toBe('modified');
    expect(submodule?.language).toBe('unknown');
  });
});
