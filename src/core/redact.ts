const SECRET_PATTERNS: RegExp[] = [
  /AKIA[0-9A-Z]{16}/g,
  /(?<key>(api[_-]?key|token|secret|password)\s*[=:]\s*)(?<quote>['\"]?)(?<value>[^'\"\s]+)/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
];

export function redactSecrets(input: string): string {
  return SECRET_PATTERNS.reduce((text, pattern) => {
    return text.replace(pattern, (...args: unknown[]) => {
      const groups = args.at(-1) as Record<string, string> | undefined;
      if (groups?.key) {
        return `${groups.key}${groups.quote ?? ''}[REDACTED]`;
      }
      return '[REDACTED_SECRET]';
    });
  }, input);
}
