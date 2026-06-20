import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { afterEach, describe, expect, it } from 'vitest';

import { collectChangeContext } from '../../src/core/diffCollector.js';
import { mcpAllowedRootsWarning } from '../../src/mcp.js';

const execFileAsync = promisify(execFile);
const transports: StdioClientTransport[] = [];

async function git(repo: string, args: string[]): Promise<void> {
  await execFileAsync('git', args, { cwd: repo, encoding: 'utf8' });
}

async function write(repo: string, filePath: string, content: string): Promise<void> {
  const fullPath = path.join(repo, filePath);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, content);
}

async function createChangedRepo(): Promise<string> {
  const repo = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-mcp-'));
  await git(repo, ['init', '-b', 'main']);
  await git(repo, ['config', 'user.email', 'test@example.com']);
  await git(repo, ['config', 'user.name', 'MergeLearn Test']);
  await write(repo, 'src/app.ts', 'export const value = 1;\n');
  await git(repo, ['add', '.']);
  await git(repo, ['commit', '-m', 'initial']);
  await write(repo, 'src/app.ts', 'export const value = 2;\n');
  return repo;
}

afterEach(async () => {
  await Promise.all(transports.splice(0).map((transport) => transport.close()));
});

async function connectClient(): Promise<Client> {
  const env = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
  const transport = new StdioClientTransport({
    command: path.join(process.cwd(), 'node_modules/.bin/tsx'),
    args: ['src/mcp.ts'],
    cwd: process.cwd(),
    env,
    stderr: 'pipe',
  });
  transports.push(transport);
  const client = new Client({ name: 'mergelearn-test', version: '0.1.0' });
  await client.connect(transport);
  return client;
}

describe('mergelearn MCP server', () => {
  it('warns when MCP allowed roots are unset', () => {
    const previous = process.env.MERGELEARN_ALLOWED_ROOTS;
    delete process.env.MERGELEARN_ALLOWED_ROOTS;
    try {
      expect(mcpAllowedRootsWarning()).toContain('MERGELEARN_ALLOWED_ROOTS is unset');
      process.env.MERGELEARN_ALLOWED_ROOTS = '/tmp';
      expect(mcpAllowedRootsWarning()).toBeUndefined();
    } finally {
      if (previous === undefined) {
        delete process.env.MERGELEARN_ALLOWED_ROOTS;
      } else {
        process.env.MERGELEARN_ALLOWED_ROOTS = previous;
      }
    }
  });

  it('exposes analyze_current_changes over stdio', async () => {
    const repo = await createChangedRepo();
    const client = await connectClient();

    const tools = await client.listTools();
    const currentTool = tools.tools.find((tool) => tool.name === 'analyze_current_changes');
    expect(currentTool).toBeDefined();
    expect(JSON.stringify(currentTool?.inputSchema)).not.toContain('baseRef');
    expect(JSON.stringify(currentTool?.inputSchema)).not.toContain('headRef');
    expect(JSON.stringify(currentTool?.inputSchema)).toContain('maxSnippets');

    const result = await client.callTool({
      name: 'analyze_current_changes',
      arguments: { repoPath: repo, format: 'json' },
    });
    const context = result.structuredContent as { totals?: { files?: number }; sourceSnippets?: unknown[]; selfCheck?: unknown[]; repoTips?: unknown[]; files?: Array<{ path: string }> };
    const directContext = await collectChangeContext({ repoPath: repo });
    const content = Array.isArray(result.content) ? result.content : [];
    const textPayload = content.find((item): item is { type: 'text'; text: string } => {
      return typeof item === 'object' && item !== null && (item as { type?: unknown }).type === 'text';
    })?.text ?? '';

    expect(result.isError).not.toBe(true);
    expect(context.totals?.files).toBe(1);
    expect(context.sourceSnippets).toEqual([]);
    expect(Array.isArray(context.selfCheck)).toBe(true);
    expect(Array.isArray(context.repoTips)).toBe(true);
    expect(context.files?.map((file) => file.path)).toEqual(directContext.files.map((file) => file.path));
    expect(context.files?.[0]?.path).toBe('src/app.ts');
    expect(JSON.parse(textPayload).totals).toEqual(directContext.totals);
  });

  it('exposes analyze_branch_diff with required baseRef', async () => {
    const repo = await createChangedRepo();
    await git(repo, ['checkout', '-b', 'feature/change-value']);
    await git(repo, ['add', '.']);
    await git(repo, ['commit', '-m', 'change value']);
    const client = await connectClient();

    const tools = await client.listTools();
    const branchTool = tools.tools.find((tool) => tool.name === 'analyze_branch_diff');
    expect(branchTool).toBeDefined();
    expect(JSON.stringify(branchTool?.inputSchema)).toContain('baseRef');

    const result = await client.callTool({
      name: 'analyze_branch_diff',
      arguments: { repoPath: repo, baseRef: 'main', format: 'json' },
    });
    const context = result.structuredContent as { mode?: string; baseRef?: string; selfCheck?: unknown[]; repoTips?: unknown[]; files?: Array<{ path: string }> };

    expect(result.isError).not.toBe(true);
    expect(context.mode).toBe('branch-diff');
    expect(context.baseRef).toBe('main');
    expect(Array.isArray(context.selfCheck)).toBe(true);
    expect(Array.isArray(context.repoTips)).toBe(true);
    expect(context.files?.[0]?.path).toBe('src/app.ts');
  });

  it('returns MCP tool errors for non-git repositories', async () => {
    const repo = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-non-git-'));
    const client = await connectClient();

    const result = await client.callTool({
      name: 'analyze_current_changes',
      arguments: { repoPath: repo, format: 'json' },
    });
    const content = Array.isArray(result.content) ? result.content : [];
    const textPayload = content.find((item): item is { type: 'text'; text: string } => {
      return typeof item === 'object' && item !== null && (item as { type?: unknown }).type === 'text';
    })?.text ?? '';

    expect(result.isError).toBe(true);
    expect(textPayload).toContain('git');
  });
});
