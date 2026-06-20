import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';

import { redactSecrets } from './redact.js';
import type { ChangedFile, SourceSnippet } from './types.js';

export interface SourceSnippetOptions {
  maxSnippets?: number;
  maxSnippetLines?: number;
}

function boundedPositiveInteger(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined || !Number.isInteger(value) || value <= 0) return fallback;
  return Math.min(value, max);
}

function shouldSnippet(file: ChangedFile): boolean {
  return !file.isBinary && file.status !== 'deleted' && file.hunks.length > 0 && !file.isDependency && !file.isConfig;
}

function snippetBounds(
  file: ChangedFile,
  totalLines: number,
  maxSnippetLines: number,
): { startLine: number; endLine: number } | undefined {
  const hunk = file.hunks.find((item) => item.newStart > 0);
  if (!hunk) return undefined;
  const startLine = Math.max(1, hunk.newStart - 2);
  const desiredEnd = Math.max(hunk.newStart, hunk.newStart + hunk.newLines + 1);
  const endLine = Math.min(totalLines, startLine + maxSnippetLines - 1, desiredEnd);
  return { startLine, endLine };
}

function isInside(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

export async function extractSourceSnippets(
  repoPath: string,
  files: ChangedFile[],
  options: SourceSnippetOptions = {},
): Promise<SourceSnippet[]> {
  const snippets: SourceSnippet[] = [];
  const maxSnippets = boundedPositiveInteger(options.maxSnippets, 8, 20);
  const maxSnippetLines = boundedPositiveInteger(options.maxSnippetLines, 10, 40);
  const realRepoPath = await realpath(repoPath);
  for (const file of files) {
    if (snippets.length >= maxSnippets || !shouldSnippet(file)) continue;
    try {
      const fullPath = path.join(repoPath, file.path);
      const realFilePath = await realpath(fullPath);
      if (!isInside(realRepoPath, realFilePath)) continue;
      const content = await readFile(realFilePath, 'utf8');
      const lines = content.split(/\r?\n/);
      const bounds = snippetBounds(file, lines.length, maxSnippetLines);
      if (!bounds) continue;
      const snippetLines = lines.slice(bounds.startLine - 1, bounds.endLine);
      const snippet = redactSecrets(snippetLines.join('\n')).trimEnd();
      if (!snippet) continue;
      snippets.push({
        path: file.path,
        startLine: bounds.startLine,
        endLine: bounds.endLine,
        content: snippet,
        reason: 'Bounded context around the first changed hunk.',
      });
    } catch {
      // Skip unreadable or non-text files; changed-file metadata remains available.
    }
  }
  return snippets;
}
