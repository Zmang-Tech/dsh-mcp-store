# MCP market sources

English | [中文](MARKET.zh.md)

The **MCP market** tab integrates Chinese open-source MCP hubs. Every request is proxied by the
Host: the page never talks to a market directly, so no CORS requirement is placed on the market and
a source without browser headers still works.

## Sources

| Source id | Name | Kind | Notes |
|---|---|---|---|
| `modelscope` | ModelScope MCP plaza (魔搭 MCP 广场) | remote OpenAPI | Default; Alibaba's open-source model community; public plaza at <https://modelscope.cn/mcp>. |
| `local` | Local index | file | A private/team catalog read from `<DSH home>/dsh-mcp-manager/market.json`. |
| `curated` | Curated fallback | bundled | A small offline list of popular Chinese MCP servers. |

When the remote source cannot be reached, the search answer is marked `degraded` and the tab shows
curated results together with the failure message instead of failing the panel.

## ModelScope adapter

Verified against the public OpenAPI on 2026-12-09. The Host calls:

| Operation | Request | Answer |
|---|---|---|
| Search | `PUT https://modelscope.cn/openapi/v1/mcp/servers` with JSON `{ "search"?: string, "page_number": number, "page_size": number, "filter"?: { "category"?: string } }` | `{ success, data: { mcp_server_list: [...], total_count } }` |
| Detail | `GET https://modelscope.cn/openapi/v1/mcp/servers/{id}` (add `?get_operational_url=true` only with a token) | `{ success, data: { id, name, chinese_name, description, author, license, source_url, tags, operational_urls, server_config, ... } }` |
| Deploy a hosted service | `POST https://modelscope.cn/openapi/v1/mcp/servers/{id}/deploy` with `Authorization: Bearer <token>` and `{ "transport_type": "streamable_http", "environment_variables": { ... } }` | deployment record, or the endpoint is read back from the detail call |
| My hosted services | `GET https://modelscope.cn/openapi/v1/mcp/servers/operational` | deployed endpoints (not used by this plugin yet) |

Constraints and behavior:

- Search needs no token for public entries. A token is only used for a private detail read, a
  `get_operational_url=true` read, or a hosted deployment. The token is typed in the panel, sent to
  the Host for that request, and never persisted or logged by this plugin. The anonymous detail
  request deliberately omits `get_operational_url=true`, because that query parameter makes the
  endpoint require authentication.
- The search body must always carry a `search` key: ModelScope refuses a paged request without it
  (HTTP 400 `InputParameterError`). The adapter sends `"search": ""` when the user has no keyword.
- `page_number × page_size` must not exceed 100 (the server answers HTTP 403 `QuotaLimitExceed`
  otherwise). The market tab uses 12 items per page.
- A detail record's `server_config` is an array; entries with earlier transports are not necessarily
  preferred, so the adapter picks the first entry it can install:
  - `transport: "stdio"` → `mcpServers[<name>]` has `command`, `args`, and `env`; the required env
    schema comes from that entry's `parameters` (`in`, `name`, `required`, `description`) and falls
    back to the record's `env_schema` when `parameters` is empty.
  - a remote transport with a `url` → installed as a `streamable-http` entry.
  - `transport: "sse"` only → refused with an explanation: the DSH MCP client supports stdio and
    streamable-http, not SSE. If the same record also offers an installable transport, that one is
    used instead.
  - no static config but `is_hosted: true` → the install dialog offers hosting the service with the
    user's token, then adds the returned streamable-http endpoint.
- The detail record also carries `is_verified`, `license`, `source_url`, and bilingual `locales`;
  the normalized item keeps them for display and marks the verified flag in the detail dialog.
- Entries are normalized into the same item shape as other sources; the install dialog shows the
  provider, transport, command/endpoint, and every declared env var/header. Secrets are rendered as
  password fields when the name looks like a key, token, secret, password, or credential.
- ModelScope's plaza data belongs to ModelScope and the individual server providers; the plugin only
  displays it in the panel and does not redistribute it. Keep the attribution line visible, cache
  responses only briefly, and never export the catalog in bulk.

## Sources evaluated and not integrated

These domestic hubs were checked while choosing a source; each is intentionally not integrated:

| Hub | Finding |
|---|---|
| mcp.so (ChatMCP) | The directory app is open source, but its data layer and API are not: `/api/*` answers 404 and `robots.txt` disallows `/api/` and `/search`. Its front end and data model were only used as a reference. |
| mcpmarket.cn / mcpstore.co (MCP Store) | Large catalog with an anonymous JSON API, but the market itself is closed-source, it declares no data license, and some of its "hosted" endpoints are third-party proxies (sometimes a bare IP). Not integrated for licensing and trust reasons. |
| 百度 MCP World (mcpworld.com) | Undocumented internal JSON endpoints, list paging/search parameters ignored (only a fixed top-100 list), no CORS, and installation JSON is embedded in Markdown. Not suitable as a primary source; watch for future documented API. |
| Alibaba Cloud Bailian / Volcano Ark / Tencent Cloud MCP | Their market consoles require sign-in and expose no public catalog API. Their open-source server repositories are candidates for the curated list instead. |
| 51mcp.com | The domain no longer serves an MCP directory. |
| mcp-cn.com, mcpcn.com, followmcp.com | Reachable Chinese MCP directories, but no stable public API was verified; not embedded. |

The curated fallback list uses verified install details for a few popular domestic servers (AMap,
Baidu Maps, 12306, DingTalk, Alibaba Cloud Ops, AntV charts, ModelScope) with their package names
and required environment variables. Provider details can change; the install form stays editable.

## Local index

Place `market.json` at `<DSH home>/dsh-mcp-manager/market.json` (on Windows Desktop usually
`C:\Users\<user>\.dsh\dsh-mcp-manager\market.json`). The file is read on every search, so edits take
effect without restarting the Host.

```json
{
  "servers": [
    {
      "id": "team-docs",
      "name": { "zh": "团队文档 MCP", "en": "Team docs MCP" },
      "description": { "zh": "内部文档检索服务", "en": "Internal documentation search" },
      "publisher": "Platform team",
      "homepage": "https://internal.example.com/docs",
      "transport": "stdio",
      "command": "npx",
      "args": ["-y", "@team/docs-mcp"],
      "env": [
        { "name": "DOCS_TOKEN", "required": true, "secret": true, "description": { "zh": "访问令牌", "en": "Access token" } }
      ],
      "tags": ["docs", "internal"]
    },
    {
      "id": "team-search",
      "name": { "zh": "团队搜索 MCP", "en": "Team search MCP" },
      "description": { "zh": "内部搜索网关", "en": "Internal search gateway" },
      "transport": "streamable-http",
      "url": "https://search.internal.example.com/mcp",
      "headers": [
        { "name": "Authorization", "required": false, "secret": true }
      ],
      "tags": ["search", "internal"]
    }
  ]
}
```

Field notes:

- `id` is required and must be unique inside the index.
- `name` and `description` accept a literal string or a `{ "zh", "en", ... }` object.
- `transport` is `stdio` or `streamable-http`; a `command` implies stdio and a `url` implies HTTP when
  `transport` is omitted.
- `env` and `headers` declare the values the install dialog asks for. `required: true` marks a
  required field, `secret: true` renders it as a password input.
- `tags` power the category filter; `publisher`, `homepage`, `repository`, and `license` are display
  fields.

## Curated fallback

`lib/market.js` ships a small list (AMap, Baidu Maps, 12306, DingTalk, Alibaba Cloud Ops, AntV
charts, ModelScope's official entry) so the market tab is useful offline. Provider details can
change; the curated entries are starting points and the UI keeps the install form editable.
`uvx` entries (Alibaba Cloud Ops) require a local `uv` installation. Update the list by editing
`CURATED_ITEMS` in `lib/market.js`.

## Adding another domestic source

1. Add a descriptor to `marketSources()` in `lib/market.js`.
2. Add an adapter module that turns the source's records into the normalized item shape (see
   `lib/modelscope.js`): `id`, localized `name`/`description`, `publisher`, `homepage`,
   `repository`, `license`, `transport`, `command`/`args`/`env`, `url`/`headers`, `tags`.
3. Wire the search/detail branches in `lib/routes.js` and add tests that stub `globalThis.fetch`.

Requests must be bounded (timeouts), use no credentials unless the user supplied them, and never
write market data to disk implicitly.
