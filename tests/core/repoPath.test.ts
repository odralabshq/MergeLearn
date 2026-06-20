import { mkdtemp, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { validateRepoPath } from '../../src/core/repoPath.js';

const originalAllowedRoots = process.env.MERGELEARN_ALLOWED_ROOTS;

afterEach(() => {
  if (originalAllowedRoots === undefined) {
    delete process.env.MERGELEARN_ALLOWED_ROOTS;
  } else {
    process.env.MERGELEARN_ALLOWED_ROOTS = originalAllowedRoots;
  }
});

describe('validateRepoPath', () => {
  it('accepts directories inside configured allowed roots', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-root-'));
    const repo = path.join(root, 'repo');
    await mkdir(repo);
    process.env.MERGELEARN_ALLOWED_ROOTS = root;

    await expect(validateRepoPath(repo)).resolves.toBe(repo);
  });

  it('rejects directories outside configured allowed roots', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-root-'));
    const repo = await mkdtemp(path.join(os.tmpdir(), 'mergelearn-outside-'));
    process.env.MERGELEARN_ALLOWED_ROOTS = root;

    await expect(validateRepoPath(repo)).rejects.toThrow(/outside allowed roots/);
  });
});
