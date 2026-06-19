import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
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

async function write(repo: string, filePath: string, content: string): Promise<void> {
  const fullPath = path.join(repo, filePath);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, content);
}

async function createEmptyRepo(prefix = 'mergelearn-eval-'): Promise<string> {
  const repo = await mkdtemp(path.join(os.tmpdir(), prefix));
  await git(repo, ['init', '-b', 'main']);
  await git(repo, ['config', 'user.email', 'test@example.com']);
  await git(repo, ['config', 'user.name', 'MergeLearn Test']);
  return repo;
}

async function commitAll(repo: string, message: string): Promise<void> {
  await git(repo, ['add', '.']);
  await git(repo, ['commit', '-m', message]);
}

async function createFixtureRepo(): Promise<string> {
  const fixture = path.join(process.cwd(), 'fixtures/typescript-api');
  const repo = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-eval-'));
  await cp(path.join(fixture, 'base'), repo, { recursive: true });
  await git(repo, ['init', '-b', 'main']);
  await git(repo, ['config', 'user.email', 'test@example.com']);
  await git(repo, ['config', 'user.name', 'MergeLearn Test']);
  await commitAll(repo, 'initial');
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
      { name: 'expected source/test files', passed: paths.includes('src/auth.ts') && paths.includes('src/auth.test.ts') },
      { name: 'expected config file', passed: paths.includes('.env.example') },
      { name: 'config risk detected', passed: riskCategories.includes('config-change') },
      { name: 'nearby auth test suppresses prod risk', passed: !context.riskHotspots.some((risk) => risk.evidence === 'src/auth.ts') },
      { name: 'self-check present', passed: packet.includes('## 7. Learning self-check') },
      { name: 'compact and grounded', passed: packet.length < 4_000 && !packet.includes('src/missing.ts') },
    ];
    const passed = checks.filter((check) => check.passed).length;
    const report = {
      total: checks.length,
      passed,
      score: passed / checks.length,
      failed: checks.filter((check) => !check.passed).map((check) => check.name),
    };

    expect(report).toEqual({ total: 6, passed: 6, score: 1, failed: [] });
  });

  it('scores deleted-test scenario for explicit coverage-loss signal', async () => {
    const repo = await createEmptyRepo('mergelearn-eval-deleted-test-');
    await write(repo, 'src/auth.ts', 'export const canDelete = true;\n');
    await write(repo, 'src/auth.test.ts', 'import "./auth";\n');
    await commitAll(repo, 'initial');
    await rm(path.join(repo, 'src/auth.test.ts'));

    const context = await collectChangeContext({ repoPath: repo });
    const packet = renderMarkdownPacket(context);
    const risk = context.riskHotspots.find((item) => item.category === 'deleted-test');

    expect({ detected: Boolean(risk), evidence: risk?.evidence, packetMentions: packet.includes('deleted-test') })
      .toEqual({ detected: true, evidence: 'src/auth.test.ts', packetMentions: true });
  });

  it('scores dependency scenario for install/runtime review signal', async () => {
    const repo = await createEmptyRepo('mergelearn-eval-dependency-');
    await write(repo, 'package.json', '{"dependencies":{"left-pad":"1.3.0"}}\n');
    await write(repo, 'package-lock.json', '{"lockfileVersion":3,"packages":{"":{"dependencies":{"left-pad":"1.3.0"}}}}\n');
    await commitAll(repo, 'initial');
    await write(repo, 'package.json', '{"dependencies":{"left-pad":"1.3.0","tiny-glob":"0.2.9"}}\n');
    await write(repo, 'package-lock.json', '{"lockfileVersion":3,"packages":{"":{"dependencies":{"left-pad":"1.3.0","tiny-glob":"0.2.9"}}}}\n');

    const context = await collectChangeContext({ repoPath: repo });
    const packet = renderMarkdownPacket(context);
    const dependencyRisks = context.riskHotspots.filter((item) => item.category === 'dependency-change');
    const evidence = dependencyRisks.map((risk) => risk.evidence).sort();

    expect({ evidence, packetMentions: packet.includes('dependency-change') })
      .toEqual({ evidence: ['package-lock.json', 'package.json'], packetMentions: true });
  });

  it('keeps docs-only changes low-noise', async () => {
    const repo = await createEmptyRepo('mergelearn-eval-docs-');
    await write(repo, 'LICENSE', 'MIT\n');
    await commitAll(repo, 'initial');
    await write(repo, 'LICENSE', 'MIT License\nCopyright Example\n');

    const context = await collectChangeContext({ repoPath: repo });

    expect(context.riskHotspots).toEqual([]);
  });
});
