import type { z } from 'zod';

import type {
  blastRadiusHintSchema,
  changeContextSchema,
  changedFileSchema,
  collectChangeContextOptionsSchema,
  diffHunkSchema,
  diffModeSchema,
  evidencePointerSchema,
  fileStatusSchema,
  repoTipSchema,
  riskHotspotSchema,
  repoContextSummarySchema,
  selfCheckQuestionSchema,
  sourceSnippetSchema,
} from './schema.js';

export type DiffMode = z.infer<typeof diffModeSchema>;
export type FileStatus = z.infer<typeof fileStatusSchema>;
export type DiffHunk = z.infer<typeof diffHunkSchema>;
export type ChangedFile = z.infer<typeof changedFileSchema>;
export type RiskHotspot = z.infer<typeof riskHotspotSchema>;
export type BlastRadiusHint = z.infer<typeof blastRadiusHintSchema>;
export type RepoContextSummary = z.infer<typeof repoContextSummarySchema>;
export type SourceSnippet = z.infer<typeof sourceSnippetSchema>;
export type EvidencePointer = z.infer<typeof evidencePointerSchema>;
export type SelfCheckQuestion = z.infer<typeof selfCheckQuestionSchema>;
export type RepoTip = z.infer<typeof repoTipSchema>;
export type ChangeContext = z.infer<typeof changeContextSchema>;
export type CollectChangeContextOptions = z.infer<typeof collectChangeContextOptionsSchema>;
