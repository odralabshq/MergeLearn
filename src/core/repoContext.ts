import path from 'node:path';

import { runGit } from './gitRunner.js';
import type { ChangedFile, RepoContextSummary } from './types.js';

function normalizeDir(filePath: string): string {
  return path.posix.dirname(filePath);
}

function stem(filePath: string): string {
  return path.posix.basename(filePath).replace(/\.(test|spec)\.[^.]+$/, '').replace(/\.[^.]+$/, '');
}

function isTestFor(filePath: string, candidate: string): boolean {
  return normalizeDir(filePath) === normalizeDir(candidate)
    && stem(filePath) === stem(candidate)
    && /\.(test|spec)\.[^.]+$/.test(path.posix.basename(candidate));
}

export async function summarizeRepoContext(repoPath: string, files: ChangedFile[]): Promise<RepoContextSummary[]> {
  const tracked = (await runGit(repoPath, ['ls-files', '-z'])).stdout.split('\0').filter(Boolean);
  return files.slice(0, 20).map((file) => {
    const dir = normalizeDir(file.path);
    const siblingFiles = tracked
      .filter((candidate) => candidate !== file.path && normalizeDir(candidate) === dir)
      .slice(0, 5);
    const nearestTests = tracked.filter((candidate) => isTestFor(file.path, candidate)).slice(0, 5);
    return {
      path: file.path,
      nearestTests,
      siblingFiles,
    };
  }).filter((summary) => summary.nearestTests.length > 0 || summary.siblingFiles.length > 0);
}
