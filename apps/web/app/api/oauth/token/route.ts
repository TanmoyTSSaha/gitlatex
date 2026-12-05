import { exchangeCode, exchangeRefresh } from "@/lib/oauth-store";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const form = new URLSearchParams(await req.text());
  const field = (name: string) => form.get(name) ?? "";
  const type = field("grant_type");

  if (type !== "authorization_code" && type !== "refresh_token") {
    return reply({ error: "unsupported_grant_type" }, 400);
  }
  const tokens =
    type === "authorization_code"
      ? await exchangeCode({
          code: field("code"),
          clientId: field("client_id"),
          redirectUri: field("redirect_uri"),
          verifier: field("code_verifier"),
        })
      : await exchangeRefresh(field("refresh_token"), field("client_id"));

  return tokens ? reply(tokens) : reply({ error: "invalid_grant" }, 400);
}
