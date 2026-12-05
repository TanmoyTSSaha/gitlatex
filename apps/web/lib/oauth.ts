// Pure OAuth rules for the MCP login: hashing, PKCE, redirect URIs, token encryption.
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
} from "node:crypto";

export const newSecret = () => randomBytes(32).toString("base64url");
export const sha256 = (value: string) => createHash("sha256").update(value).digest("base64url");

export function verifyPkce(verifier: string, challenge: string): boolean {
  return /^[A-Za-z0-9._~-]{43,128}$/.test(verifier) && sha256(verifier) === challenge;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function parse(uri: string): URL | null {
  try {
    return new URL(uri);
  } catch {
    return null;
  }
}

/** https, loopback http, or the editors' own schemes. */
export function isAllowedRedirectUri(uri: string): boolean {
  const url = parse(uri);
  if (!url || uri.length > 500 || url.hash || url.username || url.password) return false;
  if (url.protocol === "https:") return true;
  if (url.protocol === "http:") return LOOPBACK.has(url.hostname);
  return url.protocol === "cursor:" || url.protocol === "vscode:";
}

/** Exact match, except that a loopback redirect may use any port. */
export function redirectMatches(registered: string[], uri: string): boolean {
  if (!isAllowedRedirectUri(uri)) return false;
  const portless = (value: string) => {
    const url = parse(value);
    if (!url || url.protocol !== "http:" || !LOOPBACK.has(url.hostname)) return value;
    url.port = "";
    return url.href;
  };
  return registered.some((r) => portless(r) === portless(uri));
}

function key(secret: string): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, "gitlatex", "mcp-github-token", 32));
}

export function encryptToken(token: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv);
  const body = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function decryptToken(encrypted: string, secret: string): string {
  const raw = Buffer.from(encrypted, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(secret), raw.subarray(0, 12), {
    authTagLength: 16,
  });
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

/** The public origin of the app, which OAuth metadata must report. */
export function appOrigin(req: Request): string {
  const configured = process.env.AUTH_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim();
  return new URL(configured || req.url).origin;
}
