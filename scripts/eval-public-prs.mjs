import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const root = process.cwd();

function arg(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const repos = (arg('--repos', '') || '').split(',').map((item) => item.trim()).filter(Boolean);
const sample = Number(arg('--sample', '10'));
const outDir = path.resolve(arg('--out', `eval-runs/public-${new Date().toISOString().slice(0, 10)}`));
if (repos.length === 0) {
  console.error('Usage: node scripts/eval-public-prs.mjs --repos owner/repo,owner/repo --sample 10 --out eval-runs/public');
  process.exit(2);
}

async function ghJson(args) {
  const { stdout } = await execFileAsync('gh', args, { encoding: 'utf8', maxBuffer: 1024 * 1024 });
  return JSON.parse(stdout);
}

async function listPrs(repo) {
  return ghJson(['pr', 'list', '--repo', repo, '--state', 'closed', '--limit', String(sample), '--json', 'number,baseRefName,headRefName,headRepositoryOwner,headRepository']);
}

async function evaluatePr(repoSlug, pr) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-public-eval-'));
  const repoDir = path.join(dir, 'repo');
  try {
    await execFileAsync('git', ['clone', '--filter=blob:none', `https://github.com/${repoSlug}.git`, repoDir], { encoding: 'utf8', maxBuffer: 1024 * 1024 });
    await execFileAsync('git', ['fetch', 'origin', `pull/${pr.number}/head:mergelearn-pr-${pr.number}`], { cwd: repoDir, encoding: 'utf8' });
    const caseOut = path.join(outDir, repoSlug.replace('/', '__'), `pr-${pr.number}`);
    await mkdir(caseOut, { recursive: true });
    await execFileAsync('node', [path.join(root, 'dist/cli.js'), 'guard', '--repo', repoDir, '--base', `origin/${pr.baseRefName}`, '--head', `mergelearn-pr-${pr.number}`, '--out', caseOut, '--format', 'json'], { cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024 });
    const report = JSON.parse(await readFile(path.join(caseOut, 'guard-report.json'), 'utf8'));
    return { repo: repoSlug, pr: pr.number, status: report.status, questions: report.questions.length, grounded: report.questions.every((q) => q.evidence.length > 0) };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

await mkdir(outDir, { recursive: true });
const results = [];
for (const repo of repos) {
  const prs = await listPrs(repo);
  for (const pr of prs.slice(0, sample)) {
    try {
      results.push(await evaluatePr(repo, pr));
    } catch (error) {
      results.push({ repo, pr: pr.number, status: 'error', questions: 0, grounded: false, error: error instanceof Error ? error.message : String(error) });
    }
  }
}
const usable = results.filter((result) => result.status !== 'error');
const groundedRate = usable.length === 0 ? 0 : usable.filter((result) => result.grounded).length / usable.length;
const averageQuestions = usable.length === 0 ? 0 : usable.reduce((sum, result) => sum + result.questions, 0) / usable.length;
const summary = [
  '# MergeLearn Guard Public PR Evaluation',
  '',
  `Repos tested: ${repos.join(', ')}`,
  `PRs attempted: ${results.length}`,
  `Usable reports: ${usable.length}`,
  `Average questions: ${averageQuestions.toFixed(2)}`,
  `Grounded question sets: ${(groundedRate * 100).toFixed(0)}%`,
  '',
  '| Repo | PR | Status | Questions | Grounded |',
  '| --- | ---: | --- | ---: | --- |',
  ...results.map((result) => `| ${result.repo} | ${result.pr} | ${result.status} | ${result.questions} | ${result.grounded} |`),
  '',
].join('\n');
await writeFile(path.join(outDir, 'SUMMARY.md'), summary);
process.stdout.write(summary);
if (usable.length === 0 || groundedRate < 1) process.exitCode = 1;
