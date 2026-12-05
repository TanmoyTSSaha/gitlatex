// Database side of the MCP login. Only hashes of codes and tokens are stored.
import { randomUUID } from "node:crypto";
import { query } from "@/lib/db";
import { decryptToken, encryptToken, newSecret, sha256, verifyPkce } from "@/lib/oauth";

const ACCESS_SECONDS = 3600;

function secret(): string {
  const value = process.env.AUTH_SECRET?.trim();
  if (!value) throw new Error("AUTH_SECRET is not set");
  return value;
}

export type OAuthClient = { id: string; name: string; redirect_uris: string[] };

export async function registerClient(name: string, redirectUris: string[]): Promise<string> {
  const id = randomUUID();
  await query(`INSERT INTO oauth_clients (id, name, redirect_uris) VALUES ($1, $2, $3)`, [
    id,
    name,
    redirectUris,
  ]);
  return id;
}

export async function getClient(id: string): Promise<OAuthClient | null> {
  const result = await query<OAuthClient>(
    `SELECT id, name, redirect_uris FROM oauth_clients WHERE id = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

/** Record the user's approval and return a single-use authorization code. */
export async function createCode(input: {
  userId: string;
  clientId: string;
  githubToken: string;
  redirectUri: string;
  codeChallenge: string;
}): Promise<string> {
  await query(`DELETE FROM oauth_grants WHERE user_id = $1 AND client_id = $2`, [
    input.userId,
    input.clientId,
  ]);
  const grantId = randomUUID();
  await query(
    `INSERT INTO oauth_grants (id, user_id, client_id, github_token_enc) VALUES ($1, $2, $3, $4)`,
    [grantId, input.userId, input.clientId, encryptToken(input.githubToken, secret())],
  );
  const code = newSecret();
  await query(
    `INSERT INTO oauth_codes (hash, grant_id, redirect_uri, code_challenge, expires_at)
     VALUES ($1, $2, $3, $4, now() + interval '10 minutes')`,
    [sha256(code), grantId, input.redirectUri, input.codeChallenge],
  );
  return code;
}

async function issueTokens(grantId: string) {
  await query(`DELETE FROM oauth_codes WHERE expires_at < now()`);
  await query(`DELETE FROM oauth_tokens WHERE expires_at < now()`);
  const access = newSecret();
  const refresh = newSecret();
  await query(
    `INSERT INTO oauth_tokens (hash, grant_id, kind, expires_at) VALUES
       ($1, $3, 'access', now() + interval '1 hour'),
       ($2, $3, 'refresh', now() + interval '30 days')`,
    [sha256(access), sha256(refresh), grantId],
  );
  return {
    access_token: access,
    refresh_token: refresh,
    token_type: "Bearer",
    expires_in: ACCESS_SECONDS,
  };
}

export async function exchangeCode(input: {
  code: string;
  clientId: string;
  redirectUri: string;
  verifier: string;
}) {
  // DELETE … RETURNING makes the code single-use even under concurrent requests.
  const result = await query<{
    grant_id: string;
    redirect_uri: string;
    code_challenge: string;
    client_id: string;
  }>(
    `DELETE FROM oauth_codes c USING oauth_grants g
     WHERE c.hash = $1 AND c.grant_id = g.id AND c.expires_at > now()
     RETURNING c.grant_id, c.redirect_uri, c.code_challenge, g.client_id`,
    [sha256(input.code)],
  );
  const row = result.rows[0];
  if (
    !row ||
    row.client_id !== input.clientId ||
    row.redirect_uri !== input.redirectUri ||
    !verifyPkce(input.verifier, row.code_challenge)
  ) {
    return null;
  }
  return issueTokens(row.grant_id);
}

/** Rotates the refresh token; replaying an old one ends the whole grant. */
export async function exchangeRefresh(refreshToken: string, clientId: string) {
  const hash = sha256(refreshToken);
  const result = await query<{ grant_id: string }>(
    `UPDATE oauth_tokens t SET used_at = now() FROM oauth_grants g
     WHERE t.hash = $1 AND t.grant_id = g.id AND g.client_id = $2
       AND t.kind = 'refresh' AND t.used_at IS NULL AND t.expires_at > now()
     RETURNING t.grant_id`,
    [hash, clientId],
  );
  const row = result.rows[0];
  if (row) return issueTokens(row.grant_id);
  await query(
    `DELETE FROM oauth_grants WHERE id IN
       (SELECT grant_id FROM oauth_tokens WHERE hash = $1 AND used_at IS NOT NULL)`,
    [hash],
  );
  return null;
}

export type McpUser = { userId: string; githubToken: string };

export async function userForAccessToken(token: string): Promise<McpUser | null> {
  const result = await query<{ id: string; user_id: string; github_token_enc: string }>(
    `UPDATE oauth_grants g SET last_used_at = now() FROM oauth_tokens t
     WHERE t.hash = $1 AND t.grant_id = g.id AND t.kind = 'access' AND t.expires_at > now()
     RETURNING g.id, g.user_id, g.github_token_enc`,
    [sha256(token)],
  );
  const row = result.rows[0];
  if (!row) return null;
  try {
    return { userId: row.user_id, githubToken: decryptToken(row.github_token_enc, secret()) };
  } catch {
    return null; // AUTH_SECRET changed: make the agent sign in again
  }
}

export type GrantRow = { id: string; name: string; created_at: Date; last_used_at: Date | null };

export async function listGrants(userId: string): Promise<GrantRow[]> {
  const result = await query<GrantRow>(
    `SELECT g.id, c.name, g.created_at, g.last_used_at
     FROM oauth_grants g JOIN oauth_clients c ON c.id = g.client_id
     WHERE g.user_id = $1 AND EXISTS (SELECT 1 FROM oauth_tokens t WHERE t.grant_id = g.id)
     ORDER BY g.created_at DESC`,
    [userId],
  );
  return result.rows;
}

export async function revokeGrant(grantId: string, userId: string): Promise<void> {
  await query(`DELETE FROM oauth_grants WHERE id::text = $1 AND user_id = $2`, [grantId, userId]);
}
