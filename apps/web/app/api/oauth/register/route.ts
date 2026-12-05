// Dynamic client registration (RFC 7591), public clients only.
import { z } from "zod";
import { isAllowedRedirectUri } from "@/lib/oauth";
import { registerClient } from "@/lib/oauth-store";

// shortcut: open endpoint with no rate limit; add one if the clients table gets spammed.
const Body = z.object({
  client_name: z.string().max(100).optional(),
  redirect_uris: z.array(z.string()).min(1).max(10),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !parsed.data.redirect_uris.every(isAllowedRedirectUri)) {
    return Response.json({ error: "invalid_client_metadata" }, { status: 400 });
  }
  const name = parsed.data.client_name?.trim() || "Unnamed app";
  const clientId = await registerClient(name, parsed.data.redirect_uris);
  return Response.json(
    {
      client_id: clientId,
      client_name: name,
      redirect_uris: parsed.data.redirect_uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    { status: 201 },
  );
}
