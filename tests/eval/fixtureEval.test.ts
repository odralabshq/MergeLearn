import { execFile } from 'node:child_process';
import { cp, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { describe, expect, it } from 'vitest';

import { collectChangeContext } from '../../src/core/diffCollector.js';
import { renderMarkdownPacket } from '../../src/core/renderMarkdown.js';

const execFileAsync = promisify(execFile);

async function git(repo: string, args: string[]): Promise<void> {
  await execFileAsync('git', args, { cwd: repo, encoding: 'utf8' });
}

async function createFixtureRepo(): Promise<string> {
  const fixture = path.join(process.cwd(), 'fixtures/typescript-api');
  const repo = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-eval-'));
  await cp(path.join(fixture, 'base'), repo, { recursive: true });
  await git(repo, ['init', '-b', 'main']);
  await git(repo, ['config', 'user.email', 'test@example.com']);
  await git(repo, ['config', 'user.name', 'MergeLearn Test']);
  await git(repo, ['add', '.']);
  await git(repo, ['commit', '-m', 'initial']);
  await cp(path.join(fixture, 'changed'), repo, { recursive: true });
  return repo;
}

describe('fixture usefulness eval', () => {
  it('scores the TypeScript API packet against expected facts', async () => {
    const repo = await createFixtureRepo();
    const context = await collectChangeContext({ repoPath: repo });
    const packet = renderMarkdownPacket(context);
    const paths = context.files.map((file) => file.path);
    const riskCategories = context.riskHotspots.map((risk) => risk.category);
    const checks = [
      paths.includes('src/auth.ts') && paths.includes('src/auth.test.ts'),
      paths.includes('.env.example'),
      riskCategories.includes('config-change'),
      !context.riskHotspots.some((risk) => risk.evidence === 'src/auth.ts'),
      packet.includes('## 5. Learning self-check'),
      packet.length < 4_000 && !packet.includes('src/missing.ts'),
    ];

    expect(checks.filter(Boolean).length).toBe(checks.length);
  });
});
