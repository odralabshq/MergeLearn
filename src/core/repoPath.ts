import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';

function configuredAllowedRoots(): string[] {
  return (process.env.MERGELEARN_ALLOWED_ROOTS ?? '')
    .split(path.delimiter)
    .map((item) => item.trim())
    .filter(Boolean);
}

async function isWithinAllowedRoot(repoPath: string, root: string): Promise<boolean> {
  const realRoot = await realpath(root);
  const relative = path.relative(realRoot, repoPath);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

export async function validateRepoPath(inputPath: string): Promise<string> {
  const resolved = await realpath(inputPath);
  const stats = await stat(resolved);
  if (!stats.isDirectory()) {
    throw new Error(`Repository path is not a directory: ${inputPath}`);
  }

  const allowedRoots = configuredAllowedRoots();
  if (allowedRoots.length === 0) return resolved;

  for (const root of allowedRoots) {
    if (await isWithinAllowedRoot(resolved, root)) return resolved;
  }
  throw new Error(`Repository path is outside allowed roots: ${inputPath}`);
}
