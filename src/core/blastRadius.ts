import path from 'node:path';

import { runGit } from './gitRunner.js';
import type { BlastRadiusHint, ChangedFile } from './types.js';

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
export const MAX_BLAST_RADIUS_SEARCH_FILES = 25;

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

function moduleLiteralPattern(stem: string): string {
  return `['\"]([^'\"]*/)?${escapeRegExp(stem)}(\\.[^'\"/]+)?['\"]`;
}

export async function analyzeBlastRadius(repoPath: string, files: ChangedFile[]): Promise<BlastRadiusHint[]> {
  const changedPaths = new Set(files.map((file) => file.path));
  const hints: BlastRadiusHint[] = [];
  const searchableFiles = files.filter(isSearchableSource).slice(0, MAX_BLAST_RADIUS_SEARCH_FILES);
  for (const file of searchableFiles) {
    const stem = sourceStem(file.path);
    if (stem.length < 3) continue;
    const pattern = moduleLiteralPattern(stem);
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
      reason: 'Low-confidence hint: tracked files contain a module-like string literal matching this changed file stem. Search is tracked-file-only and capped at 25 changed source files.',
      suggestedCheck: 'Review callers for behavior assumptions and run targeted tests around the related paths.',
    });
  }
  return hints;
}
