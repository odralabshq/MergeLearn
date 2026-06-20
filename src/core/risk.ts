import path from 'node:path';

import type { ChangedFile, RepoContextSummary, RiskHotspot } from './types.js';

function isProductionSource(file: ChangedFile): boolean {
  const codeLanguages = new Set(['go', 'java', 'javascript', 'python', 'ruby', 'rust', 'typescript']);
  return !file.isTest
    && !file.isConfig
    && !file.isDependency
    && !file.isGenerated
    && !file.isBinary
    && codeLanguages.has(file.language);
}

function normalizedStem(filePath: string): string {
  return path.posix.basename(filePath).replace(/\.(test|spec)\.[^.]+$/, '').replace(/\.[^.]+$/, '').toLowerCase();
}

function normalizedDir(filePath: string): string {
  return path.posix.dirname(filePath).toLowerCase();
}

function hasNearbyChangedTest(file: ChangedFile, files: ChangedFile[]): boolean {
  const stem = normalizedStem(file.path);
  const dir = normalizedDir(file.path);
  return files.some((candidate) => {
    if (!candidate.isTest) return false;
    return normalizedStem(candidate.path) === stem && normalizedDir(candidate.path) === dir;
  });
}

function hasExistingNearbyTest(file: ChangedFile, repoContext: RepoContextSummary[]): boolean {
  return repoContext.some((summary) => summary.path === file.path && summary.nearestTests.length > 0);
}

function dependencyReviewCheck(filePath: string): string {
  const base = path.posix.basename(filePath).toLowerCase();
  if (base === 'package-lock.json') return 'Use npm context: inspect package.json with package-lock.json, then run npm ci or npm install plus build/tests.';
  if (base === 'package.json') return 'Use npm context: inspect manifest and matching lockfile, then run npm install/build/tests.';
  if (base === 'pnpm-lock.yaml') return 'Use pnpm context: inspect package.json with pnpm-lock.yaml, then run pnpm install --frozen-lockfile and targeted tests.';
  if (base === 'yarn.lock') return 'Use Yarn context: inspect package.json with yarn.lock, then run yarn install --immutable or equivalent and targeted tests.';
  if (base === 'requirements.txt') return 'Use pip context: inspect requirements changes, recreate the environment, and run import/build tests.';
  if (base === 'pyproject.toml' || base === 'poetry.lock') return 'Use Python project context: inspect pyproject/lock changes, refresh the environment, and run package tests.';
  if (base === 'go.mod' || base === 'go.sum') return 'Use Go module context: run go mod tidy/download and go test ./... or targeted packages.';
  if (base === 'cargo.toml' || base === 'cargo.lock') return 'Use Cargo context: run cargo update/check/test as appropriate and inspect lockfile intent.';
  return 'Run install/build checks and inspect lockfile intent.';
}

function hotspot(input: Omit<RiskHotspot, 'confidence'> & Partial<Pick<RiskHotspot, 'confidence'>>): RiskHotspot {
  return { confidence: 'medium', ...input };
}

function riskRank(risk: RiskHotspot): number {
  if (risk.level === 'high') return 0;
  if (risk.level === 'medium') return 1;
  return 2;
}

function sortRisks(risks: RiskHotspot[]): RiskHotspot[] {
  return [...risks].sort((a, b) => {
    return riskRank(a) - riskRank(b)
      || a.evidence.localeCompare(b.evidence)
      || a.category.localeCompare(b.category);
  });
}

export function analyzeRiskHotspots(files: ChangedFile[], repoContext: RepoContextSummary[] = []): RiskHotspot[] {
  const risks: RiskHotspot[] = [];
  const totalChangedLines = files.reduce((sum, file) => sum + file.additions + file.deletions, 0);
  if (files.length >= 20 || totalChangedLines >= 500) {
    risks.push(hotspot({
      level: 'medium',
      confidence: 'low',
      category: 'large-diff',
      evidence: `${files.length} files, ${totalChangedLines} changed lines`,
      why: 'Large diffs are harder to review completely and can hide unrelated concerns.',
      suggestedCheck: 'Split if possible, or review by subsystem with targeted tests for each area.',
    }));
  }
  for (const file of files) {
    if (file.isDependency) {
      risks.push(hotspot({
        level: 'medium',
        confidence: 'high',
        category: 'dependency-change',
        evidence: file.path,
        why: 'Dependency manifests can change install, build, or runtime behavior.',
        suggestedCheck: dependencyReviewCheck(file.path),
      }));
    }
    if (file.isConfig) {
      risks.push(hotspot({
        level: 'medium',
        confidence: 'high',
        category: 'config-change',
        evidence: file.path,
        why: 'Configuration changes can alter environments or deployment behavior.',
        suggestedCheck: 'Verify defaults, required variables, and environment-specific behavior.',
      }));
    }
    if (file.isTest && file.status === 'deleted') {
      risks.push(hotspot({
        level: 'high',
        confidence: 'high',
        category: 'deleted-test',
        evidence: file.path,
        why: 'Deleting tests can silently reduce coverage for changed behavior.',
        suggestedCheck: 'Confirm replacement coverage or justify the removed test.',
      }));
    }
    if (isProductionSource(file) && file.status === 'deleted') {
      risks.push(hotspot({
        level: 'high',
        confidence: 'high',
        category: 'deleted-production-file',
        evidence: file.path,
        why: 'Deleting production files can remove expected runtime behavior.',
        suggestedCheck: 'Confirm callers were removed or migrated and coverage still exists.',
      }));
    }
    if (isProductionSource(file) && file.status !== 'deleted' && !hasNearbyChangedTest(file, files) && !hasExistingNearbyTest(file, repoContext)) {
      risks.push(hotspot({
        level: 'medium',
        confidence: 'medium',
        category: 'prod-code-without-test',
        evidence: file.path,
        why: 'Production code changed without a nearby changed test in this diff.',
        suggestedCheck: 'Run existing nearest tests or add focused coverage for the changed behavior.',
      }));
    }
  }
  return sortRisks(risks);
}
