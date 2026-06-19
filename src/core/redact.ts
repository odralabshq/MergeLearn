type RedactionPattern = {
  pattern: RegExp;
  replacement?: string;
};

const SECRET_PATTERNS: RedactionPattern[] = [
  { pattern: /AKIA[0-9A-Z]{16}/g },
  { pattern: /gh[pousr]_[A-Za-z0-9_]{20,}/g },
  { pattern: /xox[baprs]-[A-Za-z0-9-]{10,}/g },
  { pattern: /AIza[0-9A-Za-z_-]{35}/g },
  { pattern: /Bearer\s+[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, replacement: 'Bearer [REDACTED]' },
  { pattern: /(?<scheme>[a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi, replacement: '$<scheme>[REDACTED]@' },
  { pattern: /(?<key>(api[_-]?key|token|secret|password)\s*[=:]\s*)(?<quote>['\"]?)(?<value>[^'\"\s]+)/gi },
  { pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g },
];

export function redactSecrets(input: string): string {
  return SECRET_PATTERNS.reduce((text, item) => {
    return text.replace(item.pattern, (...args: unknown[]) => {
      const groups = args.at(-1) as Record<string, string> | undefined;
      if (groups?.scheme) return `${groups.scheme}[REDACTED]@`;
      if (item.replacement) return item.replacement;
      if (groups?.key) return `${groups.key}${groups.quote ?? ''}[REDACTED]`;
      return '[REDACTED_SECRET]';
    });
  }, input);
}
