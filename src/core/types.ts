import type { z } from 'zod';

import type {
  changeContextSchema,
  changedFileSchema,
  collectChangeContextOptionsSchema,
  diffHunkSchema,
  diffModeSchema,
  fileStatusSchema,
} from './schema.js';

export type DiffMode = z.infer<typeof diffModeSchema>;
export type FileStatus = z.infer<typeof fileStatusSchema>;
export type DiffHunk = z.infer<typeof diffHunkSchema>;
export type ChangedFile = z.infer<typeof changedFileSchema>;
export type ChangeContext = z.infer<typeof changeContextSchema>;
export type CollectChangeContextOptions = z.infer<typeof collectChangeContextOptionsSchema>;
