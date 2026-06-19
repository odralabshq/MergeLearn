const SAFE_REF = /^[A-Za-z0-9][A-Za-z0-9._/@+-]*$/;

export function validateGitRef(ref: string, label = 'ref'): string {
  if (!SAFE_REF.test(ref)) {
    throw new Error(`Unsafe ${label}: ${ref}`);
  }
  if (
    ref.startsWith('-') ||
    ref.includes('..') ||
    ref.includes('@{') ||
    ref.includes('//') ||
    ref.endsWith('.') ||
    ref.endsWith('.lock') ||
    ref.length > 200
  ) {
    throw new Error(`Unsafe ${label}: ${ref}`);
  }
  return ref;
}
