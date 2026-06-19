#!/usr/bin/env node
import { Command } from 'commander';

import { collectChangeContext } from './core/diffCollector.js';
import { renderMarkdownPacket } from './core/renderMarkdown.js';

const program = new Command();

program
  .name('mergelearn')
  .description('Local Git/MCP assistant for understanding code changes')
  .version('0.1.0');

program
  .command('analyze')
  .description('Analyze current Git changes or a branch diff')
  .option('-r, --repo <path>', 'repository path', process.cwd())
  .option('-b, --base <ref>', 'base ref for branch diff')
  .option('--head <ref>', 'head ref for branch diff', 'HEAD')
  .option('-f, --format <format>', 'json or markdown', 'markdown')
  .option('--raw-diff', 'include raw diff in JSON output', false)
  .action(async (options: { repo: string; base?: string; head?: string; format: string; rawDiff: boolean }) => {
    const context = await collectChangeContext({
      repoPath: options.repo,
      baseRef: options.base,
      headRef: options.head,
      includeRawDiff: options.rawDiff,
    });

    if (options.format === 'json') {
      process.stdout.write(`${JSON.stringify(context, null, 2)}\n`);
      return;
    }

    if (options.format !== 'markdown') {
      throw new Error(`Unsupported format: ${options.format}`);
    }

    process.stdout.write(renderMarkdownPacket(context));
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`mergelearn: ${message}\n`);
  process.exitCode = 1;
});
