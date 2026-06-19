import path from 'node:path';

const languageByExtension: Record<string, string> = {
  '.cjs': 'javascript',
  '.css': 'css',
  '.go': 'go',
  '.html': 'html',
  '.js': 'javascript',
  '.java': 'java',
  '.json': 'json',
  '.jsx': 'javascript',
  '.md': 'markdown',
  '.mjs': 'javascript',
  '.py': 'python',
  '.rs': 'rust',
  '.rb': 'ruby',
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.yaml': 'yaml',
  '.yml': 'yaml',
};

const dependencyFiles = new Set([
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'requirements.txt',
  'pyproject.toml',
  'poetry.lock',
  'go.mod',
  'go.sum',
  'Cargo.toml',
  'Cargo.lock',
]);

const configNames = new Set([
  '.env',
  '.env.example',
  'tsconfig.json',
  'vite.config.ts',
  'vitest.config.ts',
]);

export function detectLanguage(filePath: string): string {
  return languageByExtension[path.extname(filePath).toLowerCase()] ?? 'unknown';
}

export function isLikelyTest(filePath: string): boolean {
  const normalized = filePath.replaceAll('\\', '/').toLowerCase();
  return (
    normalized.includes('/test/') ||
    normalized.includes('/tests/') ||
    normalized.includes('__tests__') ||
    /(^|[.\-_])(test|spec)\.[cm]?[jt]sx?$/.test(path.basename(normalized)) ||
    /(^|[.\-_])(test|spec)\.py$/.test(path.basename(normalized))
  );
}

export function isLikelyConfig(filePath: string): boolean {
  const base = path.basename(filePath);
  const normalized = filePath.replaceAll('\\', '/').toLowerCase();
  return (
    configNames.has(base) ||
    base.startsWith('.env') ||
    normalized.includes('/.github/') ||
    normalized.includes('/config/') ||
    normalized.endsWith('.config.js') ||
    normalized.endsWith('.config.ts')
  );
}

export function isDependencyFile(filePath: string): boolean {
  return dependencyFiles.has(path.basename(filePath));
}

export function isGeneratedFile(filePath: string): boolean {
  const normalized = filePath.replaceAll('\\', '/').toLowerCase();
  return normalized.includes('/dist/') || normalized.includes('/generated/');
}
