import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const root = process.cwd();
const outDir = path.resolve(process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'eval-runs/local');

async function git(repo, args) {
  await execFileAsync('git', args, { cwd: repo, encoding: 'utf8' });
}

async function write(repo, filePath, content) {
  const fullPath = path.join(repo, filePath);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, content);
}

async function createCase(name, files, mutate) {
  const repo = await mkdtemp(path.join(os.tmpdir(), `mergelearn-eval-${name}-`));
  await git(repo, ['init', '-b', 'main']);
  await git(repo, ['config', 'user.email', 'eval@example.com']);
  await git(repo, ['config', 'user.name', 'MergeLearn Eval']);
  for (const [filePath, content] of Object.entries(files)) await write(repo, filePath, content);
  await git(repo, ['add', '.']);
  await git(repo, ['commit', '-m', 'initial']);
  await git(repo, ['switch', '-c', 'feature']);
  await mutate(repo);
  await git(repo, ['add', '.']);
  await git(repo, ['commit', '-m', `fixture ${name}`]);
  return repo;
}

const cases = [
  {
    name: 'ts-api-change',
    files: { 'src/users.ts': 'export function createUser(name: string) { return { name }; }\n', 'src/users.test.ts': 'import { createUser } from "./users";\n' },
    mutate: (repo) => write(repo, 'src/users.ts', 'export function createUser(name: string, tenantId: string) { return { name, tenantId }; }\n'),
  },
  {
    name: 'config-change',
    files: { 'package.json': '{"scripts":{"test":"vitest"},"dependencies":{}}\n', 'src/app.ts': 'export const app = true;\n' },
    mutate: (repo) => write(repo, '.github/workflows/ci.yml', 'name: CI\non: [pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm test\n'),
  },
  {
    name: 'py-function-change',
    files: { 'pkg/math.py': 'def total(items):\n    return sum(items)\n', 'tests/test_math.py': 'from pkg.math import total\n' },
    mutate: (repo) => write(repo, 'pkg/math.py', 'def total(items, discount=0):\n    return sum(items) - discount\n'),
  },
];

function scoreReport(report) {
  const fileSet = new Set(report.questions.flatMap((q) => q.evidence.map((e) => e.path).filter(Boolean)));
  const grounded = report.questions.every((q) => q.evidence.length > 0);
  const nonTrivial = report.questions.filter((q) => !/^Which files?$/i.test(q.prompt) && q.prompt.length > 40).length;
  return {
    questionCount: report.questions.length,
    grounded,
    answerable: report.questions.every((q) => q.prompt.includes('?') && q.evidence.length > 0),
    nonTrivialRatio: report.questions.length === 0 ? 0 : nonTrivial / report.questions.length,
    evidenceFiles: fileSet.size,
  };
}

await mkdir(outDir, { recursive: true });
const rows = [];
for (const item of cases) {
  const repo = await createCase(item.name, item.files, item.mutate);
  try {
    const caseOut = path.join(outDir, item.name);
    await mkdir(caseOut, { recursive: true });
    await execFileAsync('node', ['dist/cli.js', 'guard', '--repo', repo, '--base', 'main', '--head', 'HEAD', '--out', caseOut, '--format', 'json'], { cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024 });
    const report = JSON.parse(await readFile(path.join(caseOut, 'guard-report.json'), 'utf8'));
    rows.push({ name: item.name, status: report.status, risk: report.risk.level, ...scoreReport(report) });
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
}

const passed = rows.every((row) => row.status === 'questions_ready' && row.questionCount >= 2 && row.questionCount <= 5 && row.grounded && row.answerable);
const summary = [
  '# MergeLearn Guard Local Fixture Evaluation',
  '',
  `Result: ${passed ? 'PASS' : 'FAIL'}`,
  '',
  '| Fixture | Status | Risk | Questions | Grounded | Answerable | Non-trivial ratio |',
  '| --- | --- | --- | ---: | --- | --- | ---: |',
  ...rows.map((row) => `| ${row.name} | ${row.status} | ${row.risk} | ${row.questionCount} | ${row.grounded} | ${row.answerable} | ${row.nonTrivialRatio.toFixed(2)} |`),
  '',
].join('\n');
await writeFile(path.join(outDir, 'SUMMARY.md'), summary);
process.stdout.write(summary);
if (!passed) process.exitCode = 1;
