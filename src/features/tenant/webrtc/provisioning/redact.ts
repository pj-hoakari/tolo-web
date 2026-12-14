export function redactSecrets(
  message: string,
  secrets: Array<string | null | undefined>,
): string {
  const values = secrets
    .filter((secret): secret is string => !!secret && secret.length > 0)
    .sort((a, b) => b.length - a.length);
  return values.reduce(
    (text, secret) => text.split(secret).join("[redacted]"),
    message,
  );
}
