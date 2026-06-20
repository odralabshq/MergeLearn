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

export const riskHotspotSchema = z.object({
  level: z.enum(['low', 'medium', 'high']),
  confidence: z.enum(['low', 'medium', 'high']),
  category: z.enum([
    'dependency-change',
    'config-change',
    'deleted-test',
    'prod-code-without-test',
    'deleted-production-file',
    'large-diff',
  ]),
  evidence: z.string().min(1),
  why: z.string().min(1),
  suggestedCheck: z.string().min(1),
});

export const blastRadiusHintSchema = z.object({
  sourcePath: z.string().min(1),
  relatedPaths: z.array(z.string().min(1)),
  reason: z.string().min(1),
  suggestedCheck: z.string().min(1),
});

export const repoContextSummarySchema = z.object({
  path: z.string().min(1),
  nearestTests: z.array(z.string().min(1)),
  siblingFiles: z.array(z.string().min(1)),
});

export const sourceSnippetSchema = z.object({
  path: z.string().min(1),
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive(),
  content: z.string().min(1),
  reason: z.string().min(1),
});

export const evidencePointerSchema = z.object({
  kind: z.enum(['file', 'risk-hotspot', 'blast-radius-hint', 'repo-context', 'snippet', 'diff-hunk']),
  id: z.string().min(1),
  path: z.string().min(1).optional(),
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  label: z.string().min(1).optional(),
});

export const answerSchema = z.object({
  value: z.string().min(1),
  acceptable: z.array(z.string().min(1)).default([]),
});

export const selfCheckQuestionSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['concept', 'multiple-choice', 'cloze', 'repo-tip', 'explain-purpose', 'review-order', 'impact']),
  prompt: z.string().min(1),
  answer: answerSchema,
  choices: z.array(z.string().min(1)).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  evidence: z.array(evidencePointerSchema).min(1),
  provenance: z.object({
    generator: z.enum(['deterministic', 'snippet-derived', 'llm-assisted']),
    derivedFrom: z.array(z.enum(['files', 'riskHotspots', 'blastRadiusHints', 'repoContext', 'sourceSnippets', 'rawDiff'])).min(1),
    ruleId: z.string().min(1),
    version: z.string().min(1),
  }),
  privacy: z.object({
    containsSource: z.boolean().default(false),
    requiresSnippetsOptIn: z.boolean().default(false),
    redactionApplied: z.boolean().default(false),
  }),
  grading: z.object({
    mode: z.enum(['exact', 'case-insensitive', 'set-match', 'manual-review']),
    rationale: z.string().min(1).optional(),
  }),
  tags: z.array(z.string().min(1)).default([]),
});

export const repoTipSchema = z.object({
  id: z.string().min(1),
  category: z.enum(['package-manager', 'test-convention', 'nearby-test', 'missing-test', 'dependency-change', 'config-change', 'blast-radius', 'review-focus']),
  message: z.string().min(1),
  evidence: evidencePointerSchema,
  defaultSafe: z.literal(true).default(true),
});

export const changeContextSchema = z.object({
  repoPath: z.string().min(1),
  mode: diffModeSchema,
  baseRef: z.string().min(1).optional(),
  headRef: z.string().min(1).optional(),
  currentBranch: z.string().min(1).optional(),
  files: z.array(changedFileSchema),
  riskHotspots: z.array(riskHotspotSchema),
  blastRadiusHints: z.array(blastRadiusHintSchema),
  repoContext: z.array(repoContextSummarySchema),
  sourceSnippets: z.array(sourceSnippetSchema),
  selfCheck: z.array(selfCheckQuestionSchema).default([]),
  repoTips: z.array(repoTipSchema).default([]),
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
  includeSnippets: z.boolean().optional(),
  maxSnippets: z.number().int().positive().max(20).optional(),
  maxSnippetLines: z.number().int().positive().max(40).optional(),
});
