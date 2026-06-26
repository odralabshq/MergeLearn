import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const execFileAsync = promisify(execFile);
const root = process.cwd();

async function runCli(args) {
  const { stdout } = await execFileAsync('node', ['dist/cli.js', ...args], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
  });
  return stdout;
}

const json = await runCli(['analyze', '--repo', root, '--format', 'json']);
const parsed = JSON.parse(json);
if (!parsed.totals || !Array.isArray(parsed.files) || !Array.isArray(parsed.selfCheck) || !Array.isArray(parsed.repoTips)) {
  throw new Error('CLI JSON smoke did not return ChangeContext-shaped output with selfCheck/repoTips');
}

const markdown = await runCli([
  'analyze',
  '--repo', root,
  '--format', 'markdown',
  '--snippets',
  '--max-snippets', '2',
  '--max-snippet-lines', '6',
]);
if (!markdown.includes('# Change Understanding Packet')) {
  throw new Error('CLI markdown smoke did not return a packet');
}

await runCli(['analyze', '--repo', root, '--base', 'HEAD', '--format', 'json']);

const guard = await runCli(['guard', '--repo', root, '--base', 'HEAD', '--out', '.mergelearn/smoke', '--format', 'json']);
const guardReport = JSON.parse(guard);
if (!guardReport.questionSetId || !Array.isArray(guardReport.questions)) {
  throw new Error('CLI guard smoke did not return a GuardReport-shaped output');
}

const transport = new StdioClientTransport({
  command: 'node',
  args: ['dist/mcp.js'],
  cwd: root,
  env: { ...process.env, MERGELEARN_ALLOWED_ROOTS: root },
  stderr: 'pipe',
});
const client = new Client({ name: 'mergelearn-smoke', version: '0.1.0' });
try {
  await client.connect(transport);
  const tools = await client.listTools();
  const names = tools.tools.map((tool) => tool.name).sort();
  for (const expected of ['analyze_branch_diff', 'analyze_current_changes']) {
    if (!names.includes(expected)) throw new Error(`MCP smoke missing tool: ${expected}`);
  }
} finally {
  await transport.close();
}

console.log('mergelearn smoke:bin passed');
