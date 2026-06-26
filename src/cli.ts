#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { Command } from 'commander';

import { collectChangeContext } from './core/diffCollector.js';
import { loadGuardConfig, mergeGuardConfig, type GuardMode } from './core/guardConfig.js';
import { createGuardReport, renderGuardMarkdown } from './core/guardReport.js';
import { renderMarkdownPacket } from './core/renderMarkdown.js';
import { VERSION } from './version.js';

const program = new Command();

function parsePositiveInteger(value: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Expected a positive integer, got: ${value}`);
  }
  return parsed;
}

async function writeOutput(filePath: string, output: string): Promise<void> {
  const outputPath = path.resolve(filePath);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, output);
  process.stdout.write(`Wrote ${outputPath}\n`);
}

function parseMode(value: string): GuardMode {
  if (value === 'advisory' || value === 'blocking') return value;
  throw new Error(`Unsupported guard mode: ${value}`);
}

program
  .name('mergelearn')
  .description('Local Git/MCP assistant for understanding code changes')
  .version(VERSION);

program
  .command('analyze')
  .description('Analyze current Git changes or a branch diff')
  .option('-r, --repo <path>', 'repository path', process.cwd())
  .option('-b, --base <ref>', 'base ref for branch diff')
  .option('--head <ref>', 'head ref for branch diff', 'HEAD')
  .option('-f, --format <format>', 'json or markdown', 'markdown')
  .option('-o, --output <path>', 'write output to a file instead of stdout')
  .option('--raw-diff', 'include raw diff in JSON output', false)
  .option('--snippets', 'include bounded redacted source snippets', false)
  .option('--max-snippets <count>', 'maximum snippets to collect when --snippets is set', parsePositiveInteger)
  .option('--max-snippet-lines <count>', 'maximum lines per collected snippet', parsePositiveInteger)
  .action(async (options: {
    repo: string;
    base?: string;
    head?: string;
    format: string;
    output?: string;
    rawDiff: boolean;
    snippets: boolean;
    maxSnippets?: number;
    maxSnippetLines?: number;
  }) => {
    const context = await collectChangeContext({
      repoPath: options.repo,
      baseRef: options.base,
      headRef: options.head,
      includeRawDiff: options.rawDiff,
      includeSnippets: options.snippets,
      maxSnippets: options.maxSnippets,
      maxSnippetLines: options.maxSnippetLines,
    });

    let output: string;
    if (options.format === 'json') {
      output = `${JSON.stringify(context, null, 2)}\n`;
    } else if (options.format === 'markdown') {
      output = renderMarkdownPacket(context);
    } else {
      throw new Error(`Unsupported format: ${options.format}`);
    }

    if (options.output) {
      await writeOutput(options.output, output);
      return;
    }

    process.stdout.write(output);
  });

program
  .command('guard')
  .description('Generate a PR understanding guard report and optionally check PR-body answers')
  .option('-r, --repo <path>', 'repository path', process.cwd())
  .requiredOption('-b, --base <ref>', 'base ref for PR diff')
  .option('--head <ref>', 'head ref for PR diff', 'HEAD')
  .option('--mode <mode>', 'advisory or blocking', parseMode)
  .option('--config <path>', 'optional .mergelearn.yml config path')
  .option('--answers <path>', 'PR body markdown file containing MergeLearn answers')
  .option('--out <dir>', 'directory for guard-report.json and guard-summary.md', '.mergelearn')
  .option('--format <format>', 'summary, json, or markdown', 'summary')
  .action(async (options: {
    repo: string;
    base: string;
    head: string;
    mode?: GuardMode;
    config?: string;
    answers?: string;
    out: string;
    format: string;
  }) => {
    const loaded = await loadGuardConfig(options.config);
    const config = mergeGuardConfig({ ...loaded, mode: options.mode ?? loaded.mode });
    const prBody = options.answers ? await readFile(options.answers, 'utf8') : '';
    const context = await collectChangeContext({ repoPath: options.repo, baseRef: options.base, headRef: options.head });
    const report = createGuardReport(context, config, prBody);
    const markdown = renderGuardMarkdown(report);
    const outDir = path.resolve(options.out);
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, 'guard-report.json'), `${JSON.stringify(report, null, 2)}\n`);
    await writeFile(path.join(outDir, 'guard-summary.md'), markdown);

    if (options.format === 'json') {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else if (options.format === 'markdown') {
      process.stdout.write(markdown);
    } else if (options.format === 'summary') {
      process.stdout.write(`MergeLearn Guard: ${report.status} (${report.questions.length} questions, ${report.questionSetId})\n`);
    } else {
      throw new Error(`Unsupported guard format: ${options.format}`);
    }

    if (config.mode === 'blocking' && report.status !== 'passed' && !(report.status === 'no_questions' && !config.blocking.failIfNoQuestions)) {
      process.exitCode = 1;
    }
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`mergelearn: ${message}\n`);
  process.exitCode = 1;
});
