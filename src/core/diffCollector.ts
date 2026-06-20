import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import parseGitDiff, { type AnyFileChange, type AnyChunk } from 'parse-git-diff';

import { analyzeBlastRadius } from './blastRadius.js';
import {
  detectLanguage,
  isDependencyFile,
  isGeneratedFile,
  isLikelyConfig,
  isLikelyTest,
} from './classify.js';
import { hasHeadCommit, runGit } from './gitRunner.js';
import { applyGitMetadata, combineGitMetadata, type GitFileMetadata } from './gitMetadata.js';
import { validateGitRef } from './refs.js';
import { redactSecrets } from './redact.js';
import { generateRepoTips } from './repoTips.js';
import { summarizeRepoContext } from './repoContext.js';
import { analyzeRiskHotspots } from './risk.js';
import { generateSelfCheck } from './selfCheck.js';
import { extractSourceSnippets, extractSourceSnippetsFromGit } from './snippets.js';
import { validateRepoPath } from './repoPath.js';
import { changeContextSchema } from './schema.js';
import { parsePorcelainStatus, type StatusEntry } from './status.js';
import type { ChangeContext, ChangedFile, CollectChangeContextOptions, DiffHunk, FileStatus } from './types.js';

const DIFF_ARGS = ['diff', '--no-ext-diff', '--binary', '--find-renames', '--find-copies'];

function statusFromParsed(file: AnyFileChange): FileStatus {
  if (file.type === 'AddedFile') return 'added';
  if (file.type === 'DeletedFile') return 'deleted';
  if (file.type === 'RenamedFile') return 'renamed';
  if (file.type === 'ChangedFile') return 'modified';
  return 'unknown';
}

function pathFromParsed(file: AnyFileChange): { path: string; oldPath?: string } {
  if (file.type === 'RenamedFile') {
    return { path: file.pathAfter, oldPath: file.pathBefore };
  }
  return { path: file.path };
}

function summarizeChunk(chunk: AnyChunk): DiffHunk {
  if (chunk.type === 'BinaryFilesChunk') {
    return { oldStart: 0, oldLines: 0, newStart: 0, newLines: 0, additions: 0, deletions: 0 };
  }
  const additions = chunk.changes.filter((change) => change.type === 'AddedLine').length;
  const deletions = chunk.changes.filter((change) => change.type === 'DeletedLine').length;
  const oldRange = chunk.type === 'CombinedChunk' ? chunk.fromFileRangeA : chunk.fromFileRange;
  return {
    oldStart: oldRange.start,
    oldLines: oldRange.lines,
    newStart: chunk.toFileRange.start,
    newLines: chunk.toFileRange.lines,
    additions,
    deletions,
  };
}

function decorateFile(input: {
  path: string;
  oldPath?: string;
  status: FileStatus;
  hunks?: DiffHunk[];
  isBinary?: boolean;
}): ChangedFile {
  const hunks = input.hunks ?? [];
  const additions = hunks.reduce((sum, hunk) => sum + hunk.additions, 0);
  const deletions = hunks.reduce((sum, hunk) => sum + hunk.deletions, 0);

  return {
    path: input.path,
    oldPath: input.oldPath,
    status: input.status,
    additions,
    deletions,
    language: detectLanguage(input.path),
    isTest: isLikelyTest(input.path),
    isConfig: isLikelyConfig(input.path),
    isDependency: isDependencyFile(input.path),
    isGenerated: isGeneratedFile(input.path),
    isBinary: input.isBinary ?? false,
    hunks,
  };
}

function filesFromDiff(rawDiff: string): ChangedFile[] {
  if (!rawDiff.trim()) return [];
  const parsed = parseGitDiff(rawDiff);
  return parsed.files.map((file) => {
    const filePath = pathFromParsed(file);
    const hunks = file.chunks.map(summarizeChunk);
    return decorateFile({
      ...filePath,
      status: statusFromParsed(file),
      hunks,
      isBinary: file.chunks.some((chunk) => chunk.type === 'BinaryFilesChunk'),
    });
  });
}

async function synthesizeAddedFile(repoPath: string, entry: StatusEntry): Promise<ChangedFile> {
  try {
    const content = await readFile(`${repoPath}/${entry.path}`);
    const isBinary = content.includes(0);
    const additions = isBinary ? 0 : content.toString('utf8').split(/\r?\n/).filter((line, index, lines) => line || index < lines.length - 1).length;
    const hunks = additions > 0 ? [{ oldStart: 0, oldLines: 0, newStart: 1, newLines: additions, additions, deletions: 0 }] : [];
    return decorateFile({ ...entry, hunks, isBinary });
  } catch {
    return decorateFile(entry);
  }
}

async function mergeStatusOnlyFiles(repoPath: string, files: ChangedFile[], statusEntries: StatusEntry[]): Promise<ChangedFile[]> {
  const byPath = new Map(files.map((file) => [file.path, file]));
  for (const entry of statusEntries) {
    if (!byPath.has(entry.path)) {
      const file = entry.status === 'added' ? await synthesizeAddedFile(repoPath, entry) : decorateFile(entry);
      byPath.set(entry.path, file);
    }
  }
  return [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
}

function mergeMetadataOnlyFiles(files: ChangedFile[], metadata: Map<string, GitFileMetadata>): ChangedFile[] {
  const byPath = new Map(files.map((file) => [file.path, file]));
  for (const item of metadata.values()) {
    if (!byPath.has(item.path)) {
      const file = decorateFile({ ...item, hunks: [], isBinary: item.isBinary });
      byPath.set(item.path, { ...file, additions: item.additions, deletions: item.deletions });
    }
  }
  return [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
}

async function workingTreeDiff(repoPath: string): Promise<{
  rawDiff: string;
  statusEntries: StatusEntry[];
  metadata: Map<string, GitFileMetadata>;
}> {
  const status = await runGit(repoPath, ['status', '--porcelain=v1', '--untracked-files=all', '-z']);
  const statusEntries = parsePorcelainStatus(status.stdout);
  const hasHead = await hasHeadCommit(repoPath);
  const baseArgs = hasHead ? ['HEAD', '--'] : ['--cached', '--'];
  const trackedArgs = [...DIFF_ARGS, ...baseArgs];
  const tracked = await runGit(repoPath, trackedArgs);
  const nameStatus = await runGit(repoPath, ['diff', '--name-status', '-M', '-z', ...baseArgs]);
  const numstat = await runGit(repoPath, ['diff', '--numstat', '-z', ...baseArgs]);
  const untracked = statusEntries.filter((entry) => entry.status === 'added' && entry.isUntracked);
  const untrackedDiffs = await Promise.all(
    untracked.map(async (entry) => {
      const result = await runGit(repoPath, ['diff', '--no-index', '--', os.devNull, entry.path], {
        allowExitCodeOne: true,
      });
      return result.stdout;
    }),
  );
  return {
    rawDiff: [tracked.stdout, ...untrackedDiffs].filter(Boolean).join('\n'),
    statusEntries,
    metadata: combineGitMetadata(nameStatus.stdout, numstat.stdout),
  };
}

async function branchDiff(options: CollectChangeContextOptions): Promise<{ rawDiff: string; metadata: Map<string, GitFileMetadata> }> {
  const base = validateGitRef(options.baseRef ?? '', 'base ref');
  const head = validateGitRef(options.headRef ?? 'HEAD', 'head ref');
  const range = `${base}...${head}`;
  const result = await runGit(options.repoPath, [...DIFF_ARGS, range, '--']);
  const nameStatus = await runGit(options.repoPath, ['diff', '--name-status', '-M', '-z', range, '--']);
  const numstat = await runGit(options.repoPath, ['diff', '--numstat', '-z', range, '--']);
  return { rawDiff: result.stdout, metadata: combineGitMetadata(nameStatus.stdout, numstat.stdout) };
}

function totals(files: ChangedFile[]): ChangeContext['totals'] {
  return {
    files: files.length,
    additions: files.reduce((sum, file) => sum + file.additions, 0),
    deletions: files.reduce((sum, file) => sum + file.deletions, 0),
  };
}

type FinalizeContextInput = Omit<ChangeContext, 'riskHotspots' | 'selfCheck' | 'repoTips' | 'totals'> & {
  rawDiffSource?: string;
  includeRawDiff?: boolean;
};

function finalizeContext(input: FinalizeContextInput): ChangeContext {
  const riskHotspots = analyzeRiskHotspots(input.files, input.repoContext);
  const repoTips = generateRepoTips({
    files: input.files,
    blastRadiusHints: input.blastRadiusHints,
    repoContext: input.repoContext,
  });
  const selfCheck = generateSelfCheck({
    files: input.files,
    riskHotspots,
    blastRadiusHints: input.blastRadiusHints,
    repoContext: input.repoContext,
    sourceSnippets: input.sourceSnippets,
    repoTips,
  });
  return changeContextSchema.parse({
    ...input,
    riskHotspots,
    repoTips,
    selfCheck,
    totals: totals(input.files),
    rawDiff: input.includeRawDiff && input.rawDiffSource ? redactSecrets(input.rawDiffSource) : undefined,
  });
}

export async function collectChangeContext(options: CollectChangeContextOptions): Promise<ChangeContext> {
  const requestedRepoPath = await validateRepoPath(options.repoPath);
  const topLevel = await runGit(requestedRepoPath, ['rev-parse', '--show-toplevel']);
  const repoPath = topLevel.stdout.trim();
  const branch = await runGit(repoPath, ['branch', '--show-current']);
  const mode = options.baseRef ? 'branch-diff' : 'working-tree';
  const publicRepoPath = path.basename(repoPath);

  if (mode === 'branch-diff') {
    const { rawDiff, metadata } = await branchDiff({ ...options, repoPath });
    const files = mergeMetadataOnlyFiles(applyGitMetadata(filesFromDiff(rawDiff), metadata), metadata);
    const blastRadiusHints = await analyzeBlastRadius(repoPath, files);
    const repoContext = await summarizeRepoContext(repoPath, files);
    const sourceSnippets = options.includeSnippets ? await extractSourceSnippetsFromGit(repoPath, files, options.headRef ?? 'HEAD', {
      maxSnippets: options.maxSnippets,
      maxSnippetLines: options.maxSnippetLines,
    }) : [];
    return finalizeContext({
      repoPath: publicRepoPath,
      mode,
      baseRef: options.baseRef,
      headRef: options.headRef ?? 'HEAD',
      currentBranch: branch.stdout.trim() || undefined,
      files,
      blastRadiusHints,
      repoContext,
      sourceSnippets,
      rawDiffSource: rawDiff,
      includeRawDiff: options.includeRawDiff,
    });
  }

  const { rawDiff, statusEntries, metadata } = await workingTreeDiff(repoPath);
  const parsedFiles = applyGitMetadata(filesFromDiff(rawDiff), metadata);
  const files = await mergeStatusOnlyFiles(repoPath, mergeMetadataOnlyFiles(parsedFiles, metadata), statusEntries);
  const blastRadiusHints = await analyzeBlastRadius(repoPath, files);
  const repoContext = await summarizeRepoContext(repoPath, files);
  const sourceSnippets = options.includeSnippets ? await extractSourceSnippets(repoPath, files, {
    maxSnippets: options.maxSnippets,
    maxSnippetLines: options.maxSnippetLines,
  }) : [];
  return finalizeContext({
    repoPath: publicRepoPath,
    mode,
    currentBranch: branch.stdout.trim() || undefined,
    files,
    blastRadiusHints,
    repoContext,
    sourceSnippets,
    rawDiffSource: rawDiff,
    includeRawDiff: options.includeRawDiff,
  });
}
