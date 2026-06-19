import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { afterEach, describe, expect, it } from 'vitest';

import { collectChangeContext } from '../../src/core/diffCollector.js';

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

describe('MergeLearn MCP server', () => {
  it('exposes analyze_current_changes over stdio', async () => {
    const repo = await createChangedRepo();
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

    const tools = await client.listTools();
    expect(tools.tools.map((tool) => tool.name)).toContain('analyze_current_changes');

    const result = await client.callTool({
      name: 'analyze_current_changes',
      arguments: { repoPath: repo, format: 'json' },
    });
    const context = result.structuredContent as { totals?: { files?: number }; files?: Array<{ path: string }> };
    const directContext = await collectChangeContext({ repoPath: repo });
    const textPayload = result.content.find((item) => item.type === 'text')?.text ?? '';

    expect(result.isError).not.toBe(true);
    expect(context.totals).toEqual(directContext.totals);
    expect(context.files?.map((file) => file.path)).toEqual(directContext.files.map((file) => file.path));
    expect(context.files?.[0]?.path).toBe('src/app.ts');
    expect(JSON.parse(textPayload).totals).toEqual(directContext.totals);
  });
});
