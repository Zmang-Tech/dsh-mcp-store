# dsh-mcp-store

[![CI](https://github.com/Zmang-Tech/dsh-mcp-store/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/Zmang-Tech/dsh-mcp-store/actions/workflows/ci.yml)

MCP Store is a unified MCP and plugin manager for **DeepSeek Harness (DSH)** — a sidebar console
that manages the Host's MCP server fleet and plugin inventory in one place, and installs MCP servers
from the Chinese open-source **ModelScope MCP plaza** (with a private local index and an offline
curated list as additional sources).

English | [中文](README.zh.md)

**Repository topics:** `dsh` · `dsh-plugin` · `deepseek-harness`

## What it does

The plugin adds an **MCP Store** entry to the Web sidebar. Its page has four tabs:

| Tab | What you can do |
|---|---|
| **MCP servers** | See every managed MCP server with its live status (connected, connecting, reconnecting, disabled, waiting for credentials, cleanup failure), add/edit/enable/disable/delete servers with a form, test a connection without touching the running instance, reconnect a server, and browse the tools each server currently provides (name, description, and parameter schema). |
| **Plugins** | Read the Host's plugin inventory in one snapshot: every bundle, each declared plugin row, its fiber phase, diagnostics, and read-only reasons; toggle bundles and addressable rows. |
| **MCP market** | Search a domestic open-source MCP market, inspect an entry, and install it into the current profile. The default source is the ModelScope MCP plaza; a private/local JSON index and an offline curated list are included. |
| **Configuration** | Edit the `servers` mapping of the shipped MCP manager as YAML (or JSON) and save it through the Host configuration editor, so the profile patch stays the source of truth. |

The management logic is not duplicated: the plugin reads and drives the shipped Host services —
`@deepseek-ai/dsh-mcp-manager` (`ctx.mcpManager`), the settings/config editor
(`ctx.settings`, `ctx.configEditor`), the plugin manager (`ctx.pluginManager`), and the live tool
registry (`ctx.tools`). Configuration writes use the same path-addressed settings edits the built-in
configuration surfaces use, so unrelated or inherited servers are never restated by an edit.

## Screenshots

The screenshots below show the Chinese UI on the Desktop profile; the English UI uses the same
layout with translated labels. They were captured from the 0.1.0 build, before the final
**MCP Store** rename, so the page header still shows the working title `MCP 管理器` and the
configuration template mentions `dsh-mcp-manager`. The current build renders **MCP Store** /
`dsh-mcp-store` in the same places; every control and flow shown here is unchanged.

### MCP servers tab

![MCP servers tab: header, connected/total counters, four tabs, search and action toolbar, and the empty-state hint](docs/images/mcp-servers.png)

This is the default tab and the first thing you see after opening **MCP Store** from the sidebar:

- **Header** — the panel title and one-line summary, with the plugin version and active profile
  (`v0.1.0 · desktop`). The icons at the right collapse the panel or reload its data.
- **Status counters** — `已连接 0` (connected) and `共 0` (total) summarize the MCP fleet at a
  glance; they update after every connect, reconnect, disable, or cleanup.
- **Four tabs** — **MCP 服务** (MCP servers), **插件 209** (Plugins, with the addressable plugin-row
  count), **MCP 市场** (MCP market), and **配置文件** (Configuration).
- **Toolbar** — search by server name, command, or URL; **显示已停用** (show disabled) controls
  whether disabled servers are listed; **配置文件编辑器** jumps to the YAML configuration tab;
  **+ 添加 MCP** (+ Add MCP) opens the manual creation form.
- **Empty state** — when the profile has no MCP server configured, the panel explains both ways to
  start: add one manually with the form, or install one from the MCP market. Once servers exist,
  this area becomes a list of server cards with transport/command or URL, live status, tool count,
  and per-server actions (edit, test connection, reconnect, delete).

### Plugins tab

![Plugins tab: summary counters for plugin rows, running, failed, disabled and bundles, search, refresh, and bundle/plugin rows with status pills and toggles](docs/images/plugins.png)

The **插件** tab turns the sidebar into a compact plugin-inventory console, so both MCP servers and
the running plugin graph can be managed from one place:

- **Inventory summary** — `插件行: 209` addressable rows, `运行中: 184`, `失败: 0`, `已停用: 25`,
  and `组合包: 6/28` selected bundles in this profile. Use these counters to spot a failed or
  disabled row without opening the built-in plugin page.
- **Quick actions** — filter by plugin, bundle, or path; **刷新** re-reads the inventory from
  `ctx.pluginManager`; **打开内置插件页面** opens the Host's own plugin management surface for
  operations this panel intentionally leaves out.
- **Bundle cards** — each row starts with the bundle name and version (for example
  `@deepseek-ai/dsh-base v0.2.2-rc.5`), the number of plugin rows it contributes, and a switch that
  enables or disables the bundle as a whole. Disabling a bundle is the fastest way to unload a
  family of plugins.
- **Plugin rows** — every declared row shows its localized name, include spec, and a status pill
  such as **运行中** (running), **未运行** (not running), or **已停用** (disabled). Rows that are
  owned and managed by the plugin manager are marked **只读：由插件管理器自身管理** (read-only) and
  their switches are disabled, which prevents disabling the machinery that applies the toggles.
  The example rows include the plugin-manager tools and service, timer, hot reload, LLM service, and
  DeepSeek API extensions.

### MCP market tab

![MCP market tab: market search bar, source selector, optional ModelScope token, and result cards with tags and details buttons](docs/images/mcp-market.png)

The **MCP 市场** tab is the on-demand installation path. It defaults to the domestic open-source
ModelScope MCP plaza and keeps the profile's configuration untouched until you explicitly install:

- **Search** — search the selected market by free text; the search button submits the query and the
  result list shows the plaza entries with their display name, package identifier (for example
  `@modelcontextprotocol/fetch` or `@amap/amap-maps`), description, and tags.
- **Source selector** — **市场来源：魔搭 MCP 广场** chooses between the ModelScope plaza, a private
  local JSON index, and the offline curated fallback. The same tab is where local/private market
  entries become discoverable.
- **Optional ModelScope token** — the collapsible token field is only needed for private details
  and hosted deployment; browsing public entries works without it. The token stays in memory for
  the session and is never written into the profile.
- **Result cards** — **详情** (Details) opens the entry, showing the normalized transport/command
  and declared environment fields before installation. Installable standard-I/O and streamable-HTTP
  entries can be installed directly into the current profile; hosted entries that cannot be expressed
  as a static config can be deployed through ModelScope when the token permits it.

### Configuration tab

![Configuration tab: settings namespace, revision, server count, target config path, and YAML editor with reload, cancel and validate-and-save actions](docs/images/configuration.png)

The **配置文件** tab is the escape hatch for exact edits and bulk changes:

- **Profile metadata** — **配置命名空间: mcp-manager** is the settings namespace of the shipped
  MCP manager (not a private plugin file); **修订号** is the revision observed when the tab loaded;
  **N 个服务** is the server count parsed from the draft; **配置文件** is the composed profile path
  with a **复制** (copy) button.
- **Editor** — the text area edits the `servers` mapping as YAML (JSON with a leading `{` is also
  accepted). It ships with a header comment and a hint that server names must match
  `[A-Za-z0-9_-]{1,32}`; the Host validates the whole map again on save.
- **Actions** — **重新载入** (reload) re-reads the current configuration and resets the draft;
  **取消** discards unsaved changes; **校验并保存** validates and saves through the Host
  configuration editor, using path-addressed settings edits and revision checks. A stale revision,
  invalid YAML, or an unsupported server entry is reported inline instead of overwriting the profile.

## Requirements

- A DSH Web/Desktop profile that mounts the shipped MCP manager row (`@deepseek-ai/dsh-mcp-manager`).
  The standard Web and Desktop bundles mount it as the `mcp-manager` row.
- The profile's settings and config-editor rows (`@deepseek-ai/dsh-settings`, `@deepseek-ai/dsh-config-editor`),
  which the base bundle already provides.
- Verified against DSH `0.4.0-rc.1` on Windows Desktop; `engines.dsh` also covers DSH `0.2.2-rc.5`
  and `0.3.x` (including the legacy `ctx.tools.schemas()` registry method). Other surfaces may
  hide the sidebar entry.

Missing services do not fail plugin activation for the parts this plugin *reads*: the MCP manager,
settings, config editor, plugin manager, and tool registry are all optional and the panel reports
what is absent while keeping the rest usable (for example it still lists plugin-registered MCP
servers). Two services are required — the Web connection that registers the JSON routes and the
tool registry — and both are present in the standard Web and Desktop bundles.

## Install

### From npm

The published package is **`dsh-mcp-store`**
(<https://www.npmjs.com/package/dsh-mcp-store>).

Open **Settings → Plugins**, choose **Add plugin**, and enter `dsh-mcp-store` (or pin the exact
version, `dsh-mcp-store@0.1.3`). The bundle row `dsh-mcp-store` appears in the plugin list, and the
**MCP Store** entry appears in the sidebar after the page reloads.

### From a local folder

Point **Add plugin** at this directory instead (local folder install), or install the linked
directory with the DSH plugin manager (`install_bundle` with this package directory), then reload
the page. The `dsh.client` declaration in `package.json` makes the Web shell load `client.js`; no
separate build step is required.

### While developing

```bash
npm run check   # syntax, manifest/resources validation, unit tests
```

## Using it

### MCP servers

- **Add MCP** opens the entry form. Choose a transport:
  - `stdio` runs a local command (`command`, one argument per line, optional `KEY=VALUE` env,
    optional working directory).
  - `streamable-http` connects to a remote endpoint (`url` plus optional `KEY: VALUE` headers).
  - For secrets use the manager's `${credential:NAME}` template instead of plaintext; the Host
    resolves it through its credentials provider.
- **Test connection** probes the entry (short-lived connect + tool listing) without restarting the
  running server; failures report the stage (`connect` / `list`) and the cleanup result.
- **Reconnect** replaces the live instance and resets its reconnect budget.
- **Tools** reads the live `mcp__<server>__<tool>` schemas from the Host tool registry
  (`ctx.tools.getAll()` on DSH 0.3, falling back to `ctx.tools.schemas()` on older builds). For an
  offline server, run a connection test to discover the tool names it advertises.
- The toggle switches a server's durable `enabled` intent; disabling unmounts the instance and keeps
  the entry. Servers registered by other plugins are marked **Plugin**, and cannot be edited or
  deleted here — the owning plugin's lifecycle owns them.

### Plugins

The **Plugins** tab shows the Host's point-in-time inventory: bundles sorted with their declared
rows, plus global plugin rows. Toggle a bundle to add or remove it from the profile's bundle
selection; toggle an addressable row to write its `disabled` switch to the profile patch. Results
report `applied`, `restart-required`, `overridden`, or `failed`. Rows the plugin manager marks
read-only (its own management rows and rows the profile cannot address) show a disabled switch and a
read-only reason. **Open built-in Plugins page** jumps to the full management page for install,
update, and remove operations.

### MCP market

The default source is the ModelScope MCP plaza (`https://modelscope.cn/mcp`), whose public OpenAPI
this plugin proxies through the Host. Search, inspect, and install; the install dialog fills the
server name and any environment variables or headers the entry declares, then saves the entry and
reports it in the MCP tab.

- A ModelScope access token is **optional** and only needed to read private entries or to host a
  plaza service that has no static install command. The token is passed per request from the page,
  used for that request, and never persisted to disk; the page keeps it in memory for the current
  browser session while you use the market tab.
- Entries whose detail publishes a `server_config` install directly (stdio `npx`/`node` commands or
  a remote URL). SSE-only entries are refused with an explanation, because the DSH MCP client
  supports `stdio` and `streamable-http` but not SSE. Hosted entries without a static config are
  deployed to the caller's ModelScope account with `transport_type: streamable_http`, and the
  returned endpoint is added as a `streamable-http` server. A deploy usually finishes within about
  two minutes; the dialog stays busy until the Host answers.
- **Local index**: place a `market.json` in `<DSH home>/dsh-mcp-store/market.json` to add a
  private or team catalog. The schema is documented in [docs/MARKET.md](docs/MARKET.md).
- **Curated fallback**: a small offline list (AMap, Baidu Maps, 12306, DingTalk, Alibaba Cloud Ops,
  AntV charts, ModelScope's official entry) keeps the tab useful when the remote market is
  unreachable. `uvx` entries need a local `uv` installation.

### Configuration editor

The **Configuration** tab renders the effective `servers` mapping as YAML and saves through the
Host configuration editor. It accepts YAML or JSON (a document whose root is the server map is also
accepted), validates every entry on the Host, and refuses stale writes with the current revision.
This is the same settings namespace (`mcp-manager`) the built-in configuration forms use; a
save writes the profile patch, not a plugin-private file.

## Security and data flow

- The panel talks to the Host over the same authenticated same-origin `/api` session the Web shell
  uses; the Host registers the routes through the connection service, so an unauthenticated request
  is refused before it reaches the handlers.
- Market requests are made by the Host process to the market's public endpoints. No browser
  cross-origin access is needed, and no market data is written to disk except what the user saves
  as an MCP entry.
- A ModelScope token typed into the page travels only to the Host for that one market request. The
  plugin never logs request bodies, never persists the token to disk (the page keeps it in memory
  for the current browser session), and does not read it back.
- MCP server configuration may contain plaintext values if the user types them. Prefer the
  `${credential:NAME}` template so secrets stay in the credentials provider.

## Known limitations

- The panel is a Web surface; it renders nothing on non-Web DSH surfaces.
- MCP status comes from the shipped manager, which has no OAuth flow: an authorization challenge is
  an ordinary connection failure, and there is no interactive sign-in.
- Reconnection and probing are manager operations; a server with unconfirmed transport cleanup
  cannot be replaced or probed until the Host restarts, so those actions are disabled and the panel
  shows the restart requirement.
- Deleting a server that a lower composition layer provides only disables it in the user layer; the
  panel reports that in a toast because the inherited entry cannot be removed from here.
- Form saves send the configuration revision captured when the dialog opened, so an edit made
  elsewhere is refused with a notice instead of being silently overwritten; the captured revision is
  refreshed after a conflict so a retry can succeed. The configuration tab preserves an unsaved
  draft while you switch tabs or panels in the browser session. Leaving the panel still closes an
  open Add/Edit dialog and discards form values that were never saved.
- Diagnostic text returned by the Host (MCP client errors, plugin diagnostics, market failures) is
  shown verbatim and stays in the language the Host produced, usually English.
- Plugin toggles are limited to what the profile can address. Managed rows without a unique patch
  target are read-only, and many changes require a restart to take effect.
- The configuration editor implements a deliberately small YAML subset (block mappings, block
  sequences, flow collections, quoted/plain scalars, comments). Anchors, tags, multi-document
  streams, and block scalars are rejected with a line-numbered error instead of being misread.
- ModelScope limits `page_number × page_size` to 100 on its MCP search API; the market tab stops
  paging at that browse window and shows a hint to use search for precise results.
- The market integrates ModelScope only. Other domestic hubs were evaluated and left out on
  licensing, API-stability, or trust grounds; the reasons are listed in
  [docs/MARKET.md](docs/MARKET.md#sources-evaluated-and-not-integrated).
- Market entries are third-party content. Review the provider's documentation, license, and
  required credentials before installing.

## Development

```bash
npm test          # unit tests: host routes (fake Host services), market adapters (stub fetch),
                  # YAML subset, entry normalization, client module via vm
npm run check     # node --check + manifest/resource validation + tests
python3 scripts/build_zip.py   # dist/dsh-mcp-store-v<version>.zip with POSIX entry paths
```

CI runs `npm run check` and builds the release zip on every push and pull request. Pushing a tag
`v<version>` publishes a GitHub release whose asset is `dsh-mcp-store-v<version>.zip`.

Layout:

| Path | Role |
|---|---|
| `index.js` | Host plugin: registers the JSON API through `ctx.connection.fetch` |
| `client.js` | Browser artifact: sidebar entry + management page (`window.__ModuleLoader__`) |
| `lib/routes.js` | JSON API handlers and route registration |
| `lib/state.js` | MCP fleet/config projection and settings writes |
| `lib/plugins.js` | Plugin inventory projection and enablement changes |
| `lib/market.js` | Market source registry, normalization, local index, install entries |
| `lib/modelscope.js` | ModelScope OpenAPI adapter (search, detail, deploy) |
| `lib/yaml.js` | Dependency-free YAML subset for the configuration editor |
| `lib/entries.js` | Server entry normalization and configuration diffs |
| `lib/tools.js` | Live MCP tool schema projection from `ctx.tools` |
| `scripts/validate.mjs` | Static manifest/resource checks |
| `scripts/build_zip.py` | Release zip builder (POSIX entry paths, package-root folder) |
| `tests/` | Unit tests (`node --test`) |

No runtime dependencies. The Host half imports Node built-ins and local modules only; the browser
half imports React from the shell's module table and no Harness Client package.

## Repository topics

GitHub topics: `dsh` · `dsh-plugin` · `deepseek-harness` · `mcp` · `mcp-store` · `mcp-manager` · `mcp-market` ·
`model-context-protocol` · `modelscope`.

(The same identifiers are listed in `package.json` `keywords`.)

## License

Apache-2.0. See [LICENSE](LICENSE). Maintained by Zmang-Tech.
