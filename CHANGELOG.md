# Changelog

## 0.1.3

DSH 0.4 compatibility release.

- Support DSH 0.4.0-rc.1: `engines.dsh` now covers `^0.4.0-rc.1` alongside the DSH 0.2.2 and
  0.3 ranges. Verified the sidebar console, MCP manager and tool reads, configuration save,
  reconnects, and plugin toggles on DSH 0.4.0-rc.1.
- Fix plugin-row switches sending the profile patch id as their target. DSH's
  `pluginManager.setPluginEnabled` resolves rows by Loader `entryId`, so row switches were
  refused with `unknown-plugin`. The client now sends `entryId`, and the Host route also
  normalizes a legacy `patchId` target to the matching `entryId`.
- Added a client interaction test for the toggle target and route coverage for legacy
  patch-id normalization.

## 0.1.2

Bug-fix release for the configuration editor and plugin toggles on DSH 0.3.

- Fix **Validate and save** in the configuration tab failing with
  "the Host answered non-JSON data (HTTP 404)". DSH 0.3 stores exact Fetch routes by path and
  refuses a second registration for the same path, so the GET and POST handlers for `/config`
  and `/plugins` could not both exist. Routes that share a path are now registered once with
  their combined methods and dispatch by request method; configuration saving and plugin-row
  toggling work again.
- Fix the configuration tab's server-count label showing the raw `{count} 个服务` template
  instead of the "Servers" label.
- Strengthened route tests with a path-unique connection registry matching DSH 0.3, plus
  dispatch coverage for GET and POST on the merged configuration route.
- Verified saving a new MCP server through `POST /api/mcp-store/config` on DSH 0.3.0-rc.4; the
  added server connects and exposes its tools.

## 0.1.1

Bug-fix release for DSH 0.3 tool discovery.

- Fix **Tools** failing with "the Host tool registry is unavailable" for connected MCP servers
  after the DSH 0.3 upgrade: the Host replaced `ctx.tools.schemas()` with `ctx.tools.getAll()`.
  `lib/tools.js` now reads the live `ToolDefinition` list from `getAll()` and keeps `schemas()`
  as a fallback for older DSH builds. The `capabilities.tools` probe uses the same check.
- When the registry cannot be read, the per-server tool count falls back to the manager's
  advertised `status.toolCount` instead of showing 0, while the Tools panel still reports the
  actual read error.
- Added unit tests for the new API path, legacy fallback, prefix matching, malformed entries,
  and unavailable/throwing registries; route tests cover the state capability and tool count.
- Verified against DSH 0.3.0-rc.4 on Windows Desktop; `engines.dsh` covers 0.2.2-rc.5 and 0.3.x.

## 0.1.0

First release.

- Renamed from the working title `dsh-mcp-manager` to **`dsh-mcp-store`** for the plugin, npm
  package, GitHub repository, release zip, and visible sidebar entry (row id `dsh-mcp-store`).
- Published as `dsh-mcp-store` on npm.
- CI on every push/PR and a GitHub Release workflow that attaches
  `dsh-mcp-store-v<version>.zip` on `v*` tags.
- Sidebar console with four tabs: MCP servers, plugins, MCP market, and configuration.
- MCP fleet view over the shipped `@deepseek-ai/dsh-mcp-manager`: live status, per-server tool
  schemas read from the Host tool registry, add/edit/enable/disable/delete forms, connection test
  without touching the live instance, and reconnect.
- Plugin inventory view over `ctx.pluginManager` with bundle and addressable-row enablement toggles.
- ModelScope (魔搭) MCP market adapter over its public OpenAPI: search, detail, direct install from
  `server_config`, optional token for private details and hosted deployment; local JSON index and
  offline curated fallback sources.
- Configuration editor for the manager's `servers` mapping in a dependency-free YAML subset (JSON is
  accepted too), saved through the Host configuration editor with revision checks.
- Bilingual English/Chinese documentation and UI dictionaries.
- UX hardening from review: single in-flight operation tracking per server, localized probe
  results, tools refresh and re-test, disabled/cleanup action gating, delete confirmation with a
  target name, focus-trapped dialogs that cannot be dismissed while saving, tab and configuration
  draft persistence across panel navigation, stale-write conflict recovery, required market-field
  validation, overwrite confirmation, and http(s)-only sanitization of untrusted market links.
- Host route unit tests, market adapter tests with a stubbed fetch, YAML/entry tests, and a vm-based
  client module test; static manifest/resource validation script.
