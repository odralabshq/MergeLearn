#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

import { collectChangeContext } from './core/diffCollector.js';
import { loadGuardConfig, mergeGuardConfig, type GuardMode } from './core/guardConfig.js';
import { createGuardReport, renderGuardMarkdown } from './core/guardReport.js';

const execFileAsync = promisify(execFile);

type PullRequestEvent = {
  pull_request?: {
    body?: string | null;
    base?: { sha?: string; ref?: string };
    head?: { sha?: string; ref?: string };
    draft?: boolean;
  };
};

function input(name: string, fallback = ''): string {
  return process.env[`INPUT_${name.replace(/-/g, '_').toUpperCase()}`] || fallback;
}

function parseMode(value: string): GuardMode {
  return value === 'blocking' ? 'blocking' : 'advisory';
}

async function readEvent(): Promise<PullRequestEvent> {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath) return {};
  return JSON.parse(await readFile(eventPath, 'utf8')) as PullRequestEvent;
}

async function bestEffortFetch(repo: string, refs: string[]): Promise<void> {
  const uniqueRefs = [...new Set(refs.filter(Boolean))];
  if (uniqueRefs.length === 0) return;
  try {
    await execFileAsync('git', ['fetch', '--no-tags', '--depth=100', 'origin', ...uniqueRefs], { cwd: repo, encoding: 'utf8' });
  } catch {
    // actions/checkout with fetch-depth: 0 usually already has the refs. Ignore fetch failures and let git diff surface real failures.
  }
}

async function main(): Promise<void> {
  const repo = input('repo', process.env.GITHUB_WORKSPACE ?? process.cwd());
  const event = await readEvent();
  const pr = event.pull_request;
  if (input('skip-draft', 'true') === 'true' && pr?.draft) {
    process.stdout.write('MergeLearn Guard skipped draft PR.\n');
    return;
  }

  const base = input('base', pr?.base?.sha ?? pr?.base?.ref ?? 'origin/main');
  const head = input('head', pr?.head?.sha ?? pr?.head?.ref ?? 'HEAD');
  await bestEffortFetch(repo, [base, head]);

  const loaded = await loadGuardConfig(input('config') ? path.resolve(repo, input('config')) : undefined);
  const config = mergeGuardConfig({ ...loaded, mode: parseMode(input('mode', loaded.mode)) });
  const context = await collectChangeContext({ repoPath: repo, baseRef: base, headRef: head });
  const report = createGuardReport(context, config, pr?.body ?? '');
  const markdown = renderGuardMarkdown(report);
  const outDir = path.resolve(repo, input('out', '.mergelearn'));
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, 'guard-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(path.join(outDir, 'guard-summary.md'), markdown);

  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath && config.output.jobSummary) await writeFile(summaryPath, markdown, { flag: 'a' });
  process.stdout.write(`MergeLearn Guard: ${report.status} (${report.questions.length} questions, ${report.questionSetId})\n`);
  if (config.mode === 'blocking' && report.status !== 'passed' && !(report.status === 'no_questions' && !config.blocking.failIfNoQuestions)) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`mergelearn-action: ${message}\n`);
  process.exitCode = 1;
});
