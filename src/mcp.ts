#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { collectChangeContext } from './core/diffCollector.js';
import { changeContextSchema } from './core/schema.js';
import { renderMarkdownPacket } from './core/renderMarkdown.js';
import { VERSION } from './version.js';

const sharedInputFields = {
  repoPath: z.string().min(1),
  format: z.enum(['json', 'markdown']).default('markdown'),
  includeRawDiff: z.boolean().default(false),
  includeSnippets: z.boolean().default(false),
  maxSnippets: z.number().int().positive().max(20).default(8),
  maxSnippetLines: z.number().int().positive().max(40).default(10),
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
  maxSnippets?: number;
  maxSnippetLines?: number;
};

async function runAnalysis(input: AnalyzeInput) {
  const context = await collectChangeContext({
    repoPath: input.repoPath,
    baseRef: input.baseRef,
    headRef: input.headRef,
    includeRawDiff: input.includeRawDiff,
    includeSnippets: input.includeSnippets,
    maxSnippets: input.maxSnippets,
    maxSnippetLines: input.maxSnippetLines,
  });
  const text = input.format === 'json'
    ? JSON.stringify(context, null, 2)
    : renderMarkdownPacket(context);
  return { content: [{ type: 'text' as const, text }], structuredContent: context };
}

export function mcpAllowedRootsWarning(): string | undefined {
  if ((process.env.MERGELEARN_ALLOWED_ROOTS ?? '').trim()) return undefined;
  return 'mergelearn-mcp: warning MERGELEARN_ALLOWED_ROOTS is unset; MCP clients can request any readable repository path. Set it to a path-delimited allowlist for safer LLM use.\n';
}

export function createMergeLearnMcpServer(): McpServer {
  const server = new McpServer({
    name: 'mergelearn',
    version: VERSION,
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
  const warning = mcpAllowedRootsWarning();
  if (warning) process.stderr.write(warning);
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
