# MCP 市场来源

[English](MARKET.md) | 中文

**MCP 市场** 标签页接入国内开源 MCP 服务市场。所有请求都由 Host 代理：页面不直接访问市场，因此
市场不需要支持 CORS；即使某个来源对浏览器请求不友好，也仍可使用。

## 来源

| 来源 id | 名称 | 类型 | 说明 |
|---|---|---|---|
| `modelscope` | 魔搭 MCP 广场 | 远程 OpenAPI | 默认来源；阿里开源模型社区，广场地址 <https://modelscope.cn/mcp>。 |
| `local` | 本地索引 | 文件 | 从 `<DSH 主目录>/dsh-mcp-manager/market.json` 读取的私有/团队目录。 |
| `curated` | 内置精选 | 内置 | 少量常用国内 MCP 服务的离线列表。 |

远程来源不可达时，搜索应答会标记 `degraded`，页面在显示错误信息的同时展示内置精选结果，而不是
让整个面板失败。

## 魔搭（ModelScope）适配器

2026-12-09 按公开 OpenAPI 验证。Host 会调用：

| 操作 | 请求 | 应答 |
|---|---|---|
| 搜索 | `PUT https://modelscope.cn/openapi/v1/mcp/servers`，JSON `{ "search"?: string, "page_number": number, "page_size": number, "filter"?: { "category"?: string } }` | `{ success, data: { mcp_server_list: [...], total_count } }` |
| 详情 | `GET https://modelscope.cn/openapi/v1/mcp/servers/{id}`（只有携带令牌时才加 `?get_operational_url=true`） | `{ success, data: { id, name, chinese_name, description, author, license, source_url, tags, operational_urls, server_config, ... } }` |
| 托管部署 | `POST https://modelscope.cn/openapi/v1/mcp/servers/{id}/deploy`，带 `Authorization: Bearer <token>` 与 `{ "transport_type": "streamable_http", "environment_variables": { ... } }` | 部署记录；若未返回 URL，再从详情读取端点 |
| 我的托管服务 | `GET https://modelscope.cn/openapi/v1/mcp/servers/operational` | 已部署端点（本插件暂未使用） |

约束与行为：

- 公共条目搜索无需令牌。令牌只用于私有详情、`get_operational_url=true` 读取或托管部署；由用户在
  面板输入，按次传给 Host，插件不会持久化或记录令牌。匿名详情请求有意不带
  `get_operational_url=true`，因为该查询参数会让接口要求鉴权。
- 请求体必须始终带 `search` 键：魔搭会拒绝“分页但不带 search”的请求（HTTP 400
  `InputParameterError`）。用户没有关键词时适配器发送 `"search": ""`。
- `page_number × page_size` 不能超过 100（否则服务端返回 HTTP 403 `QuotaLimitExceed`）。市场页每页
  12 条。
- 详情中的 `server_config` 是数组，适配器选择第一个可安装的条目：
  - `transport: "stdio"` → `mcpServers[<名称>]` 含 `command`、`args`、`env`；必需的环境变量 schema
    来自该条目的 `parameters`（`in`、`name`、`required`、`description`），`parameters` 为空时回退到
    记录级 `env_schema`。
  - 带 `url` 的远程传输 → 以 `streamable-http` 条目安装。
  - 仅 `transport: "sse"` → 拒绝并说明原因：DSH 的 MCP 客户端支持 stdio 与 streamable-http，不支持
    SSE；若同一条记录还有可安装的其他传输，则改用后者。
  - 无静态配置但 `is_hosted: true` → 安装对话框允许用用户令牌托管部署，再把返回的
    streamable-http 端点加入配置。
- 详情还带 `is_verified`、`license`、`source_url` 与双语 `locales`；归一化条目会保留这些字段，并在
  详情对话框标注认证状态。
- 条目会归一化为各来源统一的结构；安装对话框展示提供方、传输方式、命令/端点以及声明的环境变量与
  请求头。名称看起来像 key/token/secret/password/credential 的字段以密码框渲染。
- 魔搭广场数据归 ModelScope 及各服务提供方所有；插件只在面板中展示，不做再分发。请保留署名行、
  仅做短时缓存，且不要批量导出目录。

## 已评估但未接入的来源

选择主来源时评估过以下国内平台，均有意不接入：

| 平台 | 结论 |
|---|---|
| mcp.so（ChatMCP） | 前端目录应用开源，但数据层与 API 不开放：`/api/*` 返回 404，`robots.txt` 禁止 `/api/` 与 `/search`。仅参考其界面与数据模型。 |
| mcpmarket.cn / mcpstore.co（MCP Store） | 目录量大且有匿名 JSON API，但市场本身闭源、未声明数据许可，部分“托管”端点是第三方代理（甚至是裸 IP）。出于许可与信任原因不接入。 |
| 百度 MCP World（mcpworld.com） | 未公开的内部 JSON 接口，列表分页/搜索参数被忽略（只能拿到固定 top-100），无 CORS，安装 JSON 藏在 Markdown 中。不适合作为主来源，后续若有正式 API 再评估。 |
| 阿里云百炼 / 火山方舟 / 腾讯云 MCP 广场 | 市场控制台需登录，未提供公开目录 API；其开源 server 仓库可作为精选来源。 |
| 51mcp.com | 域名已不再提供 MCP 目录。 |
| mcp-cn.com、mcpcn.com、followmcp.com | 可访问的中文 MCP 导航站，但未验证到稳定的公开 API，未内置。 |

内置精选用可验证的安装信息收录了少量常用国内 MCP 服务（高德地图、百度地图、12306、钉钉、阿里云
CloudOps、AntV 图表、魔搭官方入口），包含包名与所需环境变量。提供方信息可能变化，安装表单始终可
编辑；`uvx` 条目（阿里云 CloudOps）需要本机安装 `uv`。

## 本地索引

在 `<DSH 主目录>/dsh-mcp-manager/market.json` 放置 `market.json`（Windows 桌面通常为
`C:\Users\<用户>\.dsh\dsh-mcp-manager\market.json`）。每次搜索都会重新读取，编辑后无需重启 Host。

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

字段说明：

- `id` 必填，索引内唯一。
- `name`、`description` 可写字面字符串，或 `{ "zh", "en", ... }` 对象。
- `transport` 取 `stdio` 或 `streamable-http`；省略时 `command` 推断为 stdio，`url` 推断为 HTTP。
- `env`、`headers` 声明安装对话框要收集的值；`required: true` 标为必填，`secret: true` 以密码框渲染。
- `tags` 用于分类筛选；`publisher`、`homepage`、`repository`、`license` 是展示字段。

## 内置精选

`lib/market.js` 内置少量条目（高德地图、百度地图、12306、钉钉、阿里云 CloudOps、AntV 图表、魔搭
官方入口），使市场页离线也可用。提供方信息可能变化，内置条目只是起点，安装表单始终可编辑；
`uvx` 条目（阿里云 CloudOps）需要本机安装 `uv`。需要调整时修改 `lib/market.js` 的
`CURATED_ITEMS`。

## 接入其他国内来源

1. 在 `lib/market.js` 的 `marketSources()` 增加来源描述。
2. 新增适配模块，把来源记录转换为统一结构（参考 `lib/modelscope.js`）：`id`、本地化的
   `name`/`description`、`publisher`、`homepage`、`repository`、`license`、`transport`、
   `command`/`args`/`env`、`url`/`headers`、`tags`。
3. 在 `lib/routes.js` 接入搜索/详情分支，并补充以 `globalThis.fetch` 打桩的测试。

请求必须有超时上限，除用户提供的凭据外不得携带凭据，且不得隐式把市场数据写入磁盘。
