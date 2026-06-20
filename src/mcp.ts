#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { collectChangeContext } from './core/diffCollector.js';
import { changeContextSchema } from './core/schema.js';
import { renderMarkdownPacket } from './core/renderMarkdown.js';

const sharedInputFields = {
  repoPath: z.string().min(1),
  format: z.enum(['json', 'markdown']).default('markdown'),
  includeRawDiff: z.boolean().default(false),
  includeSnippets: z.boolean().default(false),
};

const currentChangesInputSchema = z.object(sharedInputFields).strict();

const branchInputSchema = z.object({
  ...sharedInputFields,
  baseRef: z.string().min(1),
  headRef: z.string().min(1).optional(),
}).strict();

type AnalyzeInput = {
  repoPath: string;
  baseRef?: string;
  headRef?: string;
  format: 'json' | 'markdown';
  includeRawDiff: boolean;
  includeSnippets: boolean;
};

async function runAnalysis(input: AnalyzeInput) {
  const context = await collectChangeContext({
    repoPath: input.repoPath,
    baseRef: input.baseRef,
    headRef: input.headRef,
    includeRawDiff: input.includeRawDiff,
    includeSnippets: input.includeSnippets,
  });
  const text = input.format === 'json'
    ? JSON.stringify(context, null, 2)
    : renderMarkdownPacket(context);
  return { content: [{ type: 'text' as const, text }], structuredContent: context };
}

export function createMergeLearnMcpServer(): McpServer {
  const server = new McpServer({
    name: 'mergelearn',
    version: '0.1.0',
  });

  server.registerTool(
    'analyze_current_changes',
    {
      title: 'Analyze current working-tree changes',
      description: 'Analyze only the local repository working tree. Use analyze_branch_diff for baseRef/headRef branch comparisons.',
      inputSchema: currentChangesInputSchema,
      outputSchema: changeContextSchema,
    },
    runAnalysis,
  );

  server.registerTool(
    'analyze_branch_diff',
    {
      title: 'Analyze Git branch diff',
      description: 'Analyze a local repository branch diff from baseRef to headRef/HEAD and return a grounded packet.',
      inputSchema: branchInputSchema,
      outputSchema: changeContextSchema,
    },
    runAnalysis,
  );

  return server;
}

export async function runStdioServer(): Promise<void> {
  const server = createMergeLearnMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runStdioServer().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`mergelearn-mcp: ${message}\n`);
    process.exitCode = 1;
  });
}
