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
  const repo = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-guard-cli-'));
  await git(repo, ['init', '-b', 'main']);
  await git(repo, ['config', 'user.email', 'test@example.com']);
  await git(repo, ['config', 'user.name', 'MergeLearn Test']);
  await write(repo, 'src/app.ts', 'export function value() { return 1; }\n');
  await git(repo, ['add', '.']);
  await git(repo, ['commit', '-m', 'initial']);
  await git(repo, ['switch', '-c', 'feature']);
  await write(repo, 'src/app.ts', 'export function value() { return 2; }\n');
  await git(repo, ['add', '.']);
  await git(repo, ['commit', '-m', 'change value']);
  return repo;
}

async function runGuard(repo: string, extra: string[] = []) {
  return execFileAsync(path.join(process.cwd(), 'node_modules/.bin/tsx'), ['src/cli.ts', 'guard', '--repo', repo, '--base', 'main', '--head', 'HEAD', ...extra], { cwd: process.cwd(), encoding: 'utf8' });
}

describe('mergelearn guard CLI', () => {
  it('writes advisory JSON and Markdown reports', async () => {
    const repo = await createRepo();
    const out = path.join(repo, '.mergelearn');
    const { stdout } = await runGuard(repo, ['--out', out]);
    const report = JSON.parse(await readFile(path.join(out, 'guard-report.json'), 'utf8')) as { status: string; questions: unknown[] };
    const markdown = await readFile(path.join(out, 'guard-summary.md'), 'utf8');
    expect(stdout).toContain('questions_ready');
    expect(report.status).toBe('questions_ready');
    expect(report.questions.length).toBeGreaterThanOrEqual(2);
    expect(markdown).toContain('MergeLearn Guard');
  });

  it('fails blocking mode without answers and passes after answer template is filled', async () => {
    const repo = await createRepo();
    const out = path.join(repo, '.mergelearn');
    await expect(runGuard(repo, ['--mode', 'blocking', '--out', out])).rejects.toMatchObject({ code: 1 });
    const report = JSON.parse(await readFile(path.join(out, 'guard-report.json'), 'utf8')) as { questionSetId: string; questions: Array<{ ordinal: number }> };
    const answers = path.join(repo, 'pr-body.md');
    const answerLines = report.questions.map((question) => `A${question.ordinal}: I reviewed the cited evidence and can explain the changed behavior for question ${question.ordinal}.`);
    await writeFile(answers, `<!-- mergelearn:answers:start -->\nQuestion set: ${report.questionSetId}\n${answerLines.join('\n')}\n<!-- mergelearn:answers:end -->\n`);
    const { stdout } = await runGuard(repo, ['--mode', 'blocking', '--answers', answers, '--out', out]);
    expect(stdout).toContain('passed');
  });
});
