# AI connector (MCP)

Tacticus Analytics exposes a read-only [Model Context Protocol](https://modelcontextprotocol.io)
server so AI assistants can answer questions about a player's guild with the
same data the web app shows them.

## Endpoints

| Path                                                | Purpose                                                        |
| --------------------------------------------------- | -------------------------------------------------------------- |
| `POST /api/mcp`                                     | Stateless Streamable HTTP, JSON responses (no SSE, no session) |
| `GET /.well-known/oauth-protected-resource/api/mcp` | RFC 9728 protected-resource metadata                           |
| `GET /.well-known/oauth-protected-resource`         | Same document at the bare well-known path                      |
| `/oauth/consent?authorization_id=...`               | Consent screen for the Supabase OAuth 2.1 server               |
| Profile → Connected apps                            | Lists authorized apps and revokes them                         |

Supported protocol versions: `2026-07-28`, `2025-11-25`, `2025-06-18` and
`2025-03-26`. Methods: `initialize`, `server/discover`, `ping`, `tools/list`,
`tools/call`.

## Authorization

The Supabase Auth OAuth 2.1 server is the authorization server. Its
authorization path must point at `/oauth/consent`, and the project must sign
tokens with an asymmetric key (RS256 or ES256).

Every `/api/mcp` request must carry `Authorization: Bearer <access token>`.
The endpoint:

1. verifies the token against the Supabase JWKS, accepting only RS256 and
   ES256, and checks `iss`, `aud` (`authenticated`), `exp`, `iat`, a UUID
   `sub`, the `authenticated` role and an OAuth `client_id` (or `azp`), so a
   plain web-session token is refused;
2. applies per-user (60/min) and per-client (600/min) limits, answering `429`
   with `Retry-After`;
3. confirms the session is still live with the auth server, so a revoked grant
   stops working at once;
4. runs the same ban-ledger check as every signed-in route.

A missing or invalid token gets `401` with
`WWW-Authenticate: Bearer resource_metadata="..."`. Missing configuration and
failed lookups refuse the request rather than allow it.

## Tools

All tools are read-only. Player tools always use the caller's own guild and
query through a Supabase client bound to the caller's token, so Postgres
row-level security applies exactly as in the web app.

| Tool                     | Data                                         |
| ------------------------ | -------------------------------------------- |
| `get_guild_raid_summary` | Season totals and per-boss damage            |
| `get_member_performance` | Per-member battles, damage and guild average |
| `get_member_trends`      | Season-over-season damage per member         |
| `get_meta_teams`         | Curated meta teams                           |
| `get_guild_war_results`  | Recent guild wars and a win/loss/draw tally  |

App admins also see `admin_list_guilds`, `admin_get_guild_raid_summary`,
`admin_get_member_performance` and `admin_get_guild_war_results`. Admin status
is re-read from the database on every `tools/list` and `tools/call`; if that
lookup fails, admin tools are hidden and calls are refused. Each admin call is
written to `audit_logs` (action `mcp.admin_tool_call`) before it runs, and a
failed audit write refuses the call.

## Configuration

Defaults come from existing settings. Optional overrides:

- `MCP_RESOURCE_URL`: canonical resource URL (default `SITE_URL` + `/api/mcp`).
- `MCP_AUTH_ISSUER`: token issuer (default `NEXT_PUBLIC_SUPABASE_URL` + `/auth/v1`).
  It must equal the `iss` claim the auth server writes, character for character.

Signing keys are fetched from `SUPABASE_URL` (the server-side Supabase URL)
when set, otherwise from `NEXT_PUBLIC_SUPABASE_URL`. Set `MCP_RESOURCE_URL` to
the host clients actually reach: MCP clients may not follow a redirect on POST.

## Token reach

An access token from the Supabase OAuth server is a normal user token: it
carries `role: authenticated` and a `client_id` claim, and row-level security
treats it like a signed-in web session. The MCP tools only read, but a client
holding the token can also call the Supabase REST API directly with the
user's rights. The consent page says so. To limit third-party clients to
reads at the database, add policies that check `auth.jwt() ->> 'client_id'`.
The token audience is the fixed `authenticated`, so any OAuth client of the
project gets a token this endpoint accepts.
