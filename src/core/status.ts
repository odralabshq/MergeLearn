import type { FileStatus } from './types.js';

export interface StatusEntry {
  path: string;
  oldPath?: string;
  status: FileStatus;
  isUntracked?: boolean;
}

function mapCode(code: string): FileStatus {
  if (code.includes('R')) return 'renamed';
  if (code.includes('C')) return 'copied';
  if (code.includes('A') || code === '??') return 'added';
  if (code.includes('D')) return 'deleted';
  if (code.includes('M')) return 'modified';
  return 'unknown';
}

export function parsePorcelainStatus(output: string): StatusEntry[] {
  const records = output.split('\0').filter(Boolean);
  const entries: StatusEntry[] = [];

  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    const code = record.slice(0, 2);
    const firstPath = record.slice(3);
    const status = mapCode(code);

    if ((code.includes('R') || code.includes('C')) && records[index + 1]) {
      entries.push({
        path: records[index + 1],
        oldPath: firstPath,
        status,
      });
      index += 1;
      continue;
    }

    entries.push({ path: firstPath, status, isUntracked: code === '??' });
  }

  return entries;
}
