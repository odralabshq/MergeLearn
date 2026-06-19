import path from 'node:path';

import { runGit } from './gitRunner.js';
import type { BlastRadiusHint, ChangedFile } from './types.js';

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sourceStem(filePath: string): string {
  return path.posix.basename(filePath).replace(/\.[^.]+$/, '');
}

function isSearchableSource(file: ChangedFile): boolean {
  return SOURCE_EXTENSIONS.has(path.posix.extname(file.path))
    && !file.isTest
    && !file.isConfig
    && !file.isDependency
    && !file.isGenerated
    && !file.isBinary
    && file.status !== 'deleted';
}

export async function analyzeBlastRadius(repoPath: string, files: ChangedFile[]): Promise<BlastRadiusHint[]> {
  const changedPaths = new Set(files.map((file) => file.path));
  const hints: BlastRadiusHint[] = [];
  for (const file of files.filter(isSearchableSource)) {
    const stem = sourceStem(file.path);
    if (stem.length < 3) continue;
    const pattern = `['\"][^'\"]*${escapeRegExp(stem)}['\"]`;
    const result = await runGit(repoPath, ['grep', '-Il', '-E', pattern, '--', '.'], { allowExitCodeOne: true });
    const relatedPaths = result.stdout
      .split('\n')
      .map((item) => item.trim())
      .filter((item) => item && !changedPaths.has(item))
      .slice(0, 5);
    if (relatedPaths.length === 0) continue;
    hints.push({
      sourcePath: file.path,
      relatedPaths,
      reason: 'Tracked files appear to import or reference this changed module path.',
      suggestedCheck: 'Review callers for behavior assumptions and run targeted tests around the related paths.',
    });
  }
  return hints;
}
