// MCP endpoint: stateless Streamable HTTP, one server per request.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { buildMcpServer } from "@/lib/mcp-tools";
import { appOrigin } from "@/lib/oauth";
import { userForAccessToken } from "@/lib/oauth-store";

export const maxDuration = 60;

export async function POST(req: Request) {
  const bearer = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const user = bearer ? await userForAccessToken(bearer) : null;
  if (!user) {
    return Response.json(
      { error: "unauthorized" },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": `Bearer resource_metadata="${appOrigin(req)}/.well-known/oauth-protected-resource/api/mcp"`,
        },
      },
    );
  }
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await buildMcpServer(user).connect(transport);
  return transport.handleRequest(req);
}

// No server-initiated stream and no sessions to end.
const notAllowed = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export const GET = notAllowed;
export const DELETE = notAllowed;
