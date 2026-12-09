# AI connector

Lets a player connect an AI app (an MCP client such as Claude) to read their
Tacticus Analytics data. Every tool is read-only. It is off unless the operator
sets `AI_CONNECTOR_ENABLED=true`; while off, `/api/mcp`, its metadata and the
`/oauth/*` pages return `404`.

## How a player connects

1. The player adds `https://<site>/api/mcp` as a connector in their AI app.
2. The app reads `/.well-known/oauth-protected-resource/api/mcp`, registers
   with the auth server and sends the player to `/oauth/consent`.
3. The consent page shows the app's name, the address it returns to and what it
   can read. Allow or Deny goes back to the app.
4. The app calls `/api/mcp` with the access token it received.

Players see and disconnect apps at `/oauth/connected-apps` (linked from the
profile). Disconnecting ends the app's sessions, so its tokens stop working at
once.

## Who can read what

- **Players** read their own guild through their own database session, so
  row-level security decides what they see, exactly as on the website.
- **App admins** may pass another guild's code. Each such call re-reads the
  admin flag (any error means "not an admin"), writes an `audit_logs` row
  (`ai_connector.admin_read`) and is refused if that write fails. Only then is
  the read made with the service role.

Only tokens issued through the OAuth flow are accepted: an ordinary website
session token has no OAuth client and gets `401`. Suspended accounts get `403`.

## Tools

| Tool                          | Reads                                                     |
| ----------------------------- | --------------------------------------------------------- |
| `get_my_profile`              | Name, guild, role, whether other guilds are readable      |
| `get_guild_raid_summary`      | Season totals for a guild                                 |
| `get_member_boss_performance` | Per-member boss damage against guild and cluster averages |
| `list_guild_war_results`      | Finished guild wars: opponent, result, score              |
| `list_meta_teams`             | Meta team definitions                                     |
| `list_guilds`                 | App admins only: every guild                              |

Season defaults to the latest; guild defaults to the caller's own.

## Limits

60 requests a minute per player and 500 a minute per app, on keys separate
from website traffic. Over the limit returns `429` with `Retry-After`.

## Enabling

The auth server needs a version that serves the grants endpoints (connected
apps), with OAuth server mode on, the authorization path set to
`/oauth/consent` and its JWT issuer set to its public URL. The gateway must
route the auth server's `/oauth/*` and `/.well-known/*` paths. Then set
`AI_CONNECTOR_ENABLED=true` on the web app.

The endpoint is stateless (JSON responses, no session id, no server stream),
supports protocol versions 2025-03-26, 2025-06-18 and 2025-11-25, and rejects
JSON-RPC batches.
