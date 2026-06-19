import { describe, expect, it } from 'vitest';

import { redactSecrets } from '../../src/core/redact.js';

const cases = [
  ['aws access key', 'AKIA' + '1'.repeat(16)],
  ['github token', 'ghp_' + 'a'.repeat(24)],
  ['slack token', 'xoxb-' + '1'.repeat(12)],
  ['google api key', 'AIza' + 'A'.repeat(35)],
  ['jwt bearer', 'Bearer ' + ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjMifQ', 'sig123'].join('.')],
  ['url credential', 'postgres://user:' + 'pass' + '@example.com/db'],
  ['generic token assignment', 'TOKEN=' + 'super-secret-value'],
  ['private key', ['-----BEGIN PRIVATE KEY-----', 'abc123', '-----END PRIVATE KEY-----'].join('\n')],
] as const;

describe('redactSecrets', () => {
  it.each(cases)('redacts %s', (_name, secret) => {
    const result = redactSecrets(`value ${secret}`);

    expect(result).not.toContain(secret);
    expect(result).toContain('[REDACTED');
  });

  it('preserves URL scheme and host around userinfo credentials', () => {
    expect(redactSecrets('postgres://user:' + 'pass' + '@example.com/db')).toBe('postgres://[REDACTED]@example.com/db');
  });
});
