export type PgPoolConfig = {
  connectionString: string;
  ssl?: { rejectUnauthorized: boolean };
};

function needsInsecureTls(connectionString: string): boolean {
  return (
    /sslmode=(require|prefer|verify-ca)/i.test(connectionString) ||
    connectionString.includes("neon.tech") ||
    connectionString.includes("vercel-storage.com")
  );
}

function stripSslModeParams(connectionString: string): string {
  try {
    const url = new URL(connectionString);
    url.searchParams.delete("sslmode");
    url.searchParams.delete("uselibpqcompat");
    return url.toString();
  } catch {
    return connectionString
      .replace(/[?&]sslmode=[^&]*/gi, "")
      .replace(/[?&]uselibpqcompat=[^&]*/gi, "")
      .replace(/\?&/, "?")
      .replace(/[?&]$/, "");
  }
}

/**
 * Build `pg` Pool options that keep Neon/Vercel TLS working without
 * pg-connection-string treating sslmode=require as verify-full (Node warning
 * that Vercel surfaces as [error]).
 */
export function buildPgPoolConfig(connectionString: string): PgPoolConfig {
  const ssl = needsInsecureTls(connectionString)
    ? { rejectUnauthorized: false }
    : undefined;
  return {
    connectionString: stripSslModeParams(connectionString),
    ...(ssl ? { ssl } : {}),
  };
}
