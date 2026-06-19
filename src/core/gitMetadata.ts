import type { ChangedFile, FileStatus } from './types.js';

export interface GitFileMetadata {
  path: string;
  oldPath?: string;
  status: FileStatus;
  additions: number;
  deletions: number;
  isBinary: boolean;
}

function statusFromCode(code: string): FileStatus {
  if (code.startsWith('R')) return 'renamed';
  if (code.startsWith('C')) return 'copied';
  if (code.startsWith('A')) return 'added';
  if (code.startsWith('D')) return 'deleted';
  if (code.startsWith('M')) return 'modified';
  return 'unknown';
}

export function parseNameStatus(output: string): Map<string, Pick<GitFileMetadata, 'path' | 'oldPath' | 'status'>> {
  const parts = output.split('\0').filter(Boolean);
  const map = new Map<string, Pick<GitFileMetadata, 'path' | 'oldPath' | 'status'>>();
  for (let index = 0; index < parts.length; index += 1) {
    const code = parts[index];
    const status = statusFromCode(code);
    if ((status === 'renamed' || status === 'copied') && parts[index + 2]) {
      const oldPath = parts[index + 1];
      const filePath = parts[index + 2];
      map.set(filePath, { path: filePath, oldPath, status });
      index += 2;
      continue;
    }
    const filePath = parts[index + 1];
    if (filePath) map.set(filePath, { path: filePath, status });
    index += 1;
  }
  return map;
}

export function parseNumstat(output: string): Map<string, Pick<GitFileMetadata, 'additions' | 'deletions' | 'isBinary'>> {
  const parts = output.split('\0').filter(Boolean);
  const map = new Map<string, Pick<GitFileMetadata, 'additions' | 'deletions' | 'isBinary'>>();
  for (let index = 0; index < parts.length; index += 1) {
    const fields = parts[index].split('\t');
    if (fields.length < 3) continue;
    const isBinary = fields[0] === '-' || fields[1] === '-';
    const additions = isBinary ? 0 : Number(fields[0]);
    const deletions = isBinary ? 0 : Number(fields[1]);
    const pathField = fields[2];
    const filePath = pathField || parts[index + 2];
    if (!pathField) index += 2;
    if (filePath) map.set(filePath, { additions, deletions, isBinary });
  }
  return map;
}

export function applyGitMetadata(files: ChangedFile[], metadata: Map<string, GitFileMetadata>): ChangedFile[] {
  return files.map((file) => {
    const item = metadata.get(file.path);
    if (!item) return file;
    return {
      ...file,
      oldPath: item.oldPath ?? file.oldPath,
      status: item.status,
      additions: item.additions,
      deletions: item.deletions,
      isBinary: item.isBinary,
    };
  });
}

export function combineGitMetadata(nameStatus: string, numstat: string): Map<string, GitFileMetadata> {
  const names = parseNameStatus(nameStatus);
  const stats = parseNumstat(numstat);
  const result = new Map<string, GitFileMetadata>();
  for (const [filePath, name] of names) {
    const stat = stats.get(filePath) ?? { additions: 0, deletions: 0, isBinary: false };
    result.set(filePath, { ...name, ...stat });
  }
  return result;
}
