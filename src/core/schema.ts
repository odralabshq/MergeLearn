import { z } from 'zod';

export const diffModeSchema = z.enum(['working-tree', 'branch-diff']);
export const fileStatusSchema = z.enum([
  'added',
  'deleted',
  'modified',
  'renamed',
  'copied',
  'unknown',
]);

export const diffHunkSchema = z.object({
  oldStart: z.number().int().nonnegative(),
  oldLines: z.number().int().nonnegative(),
  newStart: z.number().int().nonnegative(),
  newLines: z.number().int().nonnegative(),
  context: z.string().optional(),
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
});

export const changedFileSchema = z.object({
  path: z.string().min(1),
  oldPath: z.string().min(1).optional(),
  status: fileStatusSchema,
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
  language: z.string().min(1),
  isTest: z.boolean(),
  isConfig: z.boolean(),
  isDependency: z.boolean(),
  isGenerated: z.boolean(),
  isBinary: z.boolean(),
  hunks: z.array(diffHunkSchema),
});

export const changeContextSchema = z.object({
  repoPath: z.string().min(1),
  mode: diffModeSchema,
  baseRef: z.string().min(1).optional(),
  headRef: z.string().min(1).optional(),
  currentBranch: z.string().min(1).optional(),
  files: z.array(changedFileSchema),
  totals: z.object({
    files: z.number().int().nonnegative(),
    additions: z.number().int().nonnegative(),
    deletions: z.number().int().nonnegative(),
  }),
  rawDiff: z.string().optional(),
});

export const collectChangeContextOptionsSchema = z.object({
  repoPath: z.string().min(1),
  baseRef: z.string().min(1).optional(),
  headRef: z.string().min(1).optional(),
  includeRawDiff: z.boolean().optional(),
});
