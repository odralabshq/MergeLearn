import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const READ_ONLY_GIT_COMMANDS = new Set(['branch', 'diff', 'grep', 'ls-files', 'rev-parse', 'show', 'status']);

export interface GitResult {
  stdout: string;
  stderr: string;
}

export class GitCommandError extends Error {
  constructor(
    message: string,
    readonly args: string[],
    readonly stderr: string,
  ) {
    super(message);
    this.name = 'GitCommandError';
  }
}

export async function runGit(
  repoPath: string,
  args: string[],
  options: { allowExitCodeOne?: boolean } = {},
): Promise<GitResult> {
  const subcommand = args[0];
  if (!READ_ONLY_GIT_COMMANDS.has(subcommand)) {
    throw new GitCommandError(`git ${subcommand} is not allowed in analyzer mode`, args, 'read-only command whitelist');
  }
  try {
    const { stdout, stderr } = await execFileAsync('git', ['-c', 'core.quotepath=false', ...args], {
      cwd: repoPath,
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
    });
    return { stdout, stderr };
  } catch (error) {
    const err = error as NodeJS.ErrnoException & { stdout?: string; stderr?: string; code?: number };
    if (options.allowExitCodeOne && err.code === 1) {
      return { stdout: err.stdout ?? '', stderr: err.stderr ?? '' };
    }
    throw new GitCommandError(`git ${args.join(' ')} failed`, args, err.stderr ?? err.message);
  }
}

export async function hasHeadCommit(repoPath: string): Promise<boolean> {
  try {
    await runGit(repoPath, ['rev-parse', '--verify', 'HEAD']);
    return true;
  } catch {
    return false;
  }
}
