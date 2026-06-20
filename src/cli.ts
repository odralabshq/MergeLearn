#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { Command } from 'commander';

import { collectChangeContext } from './core/diffCollector.js';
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
      const outputPath = path.resolve(options.output);
      await mkdir(path.dirname(outputPath), { recursive: true });
      await writeFile(outputPath, output);
      process.stdout.write(`Wrote ${outputPath}\n`);
      return;
    }

    process.stdout.write(output);
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`mergelearn: ${message}\n`);
  process.exitCode = 1;
});
