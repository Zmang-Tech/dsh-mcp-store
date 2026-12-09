# dsh-mcp-manager

[![CI](https://github.com/Zmang-Tech/dsh-mcp-manager/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/Zmang-Tech/dsh-mcp-manager/actions/workflows/ci.yml)

**DeepSeek Harness（DSH）** 的统一 MCP 与插件管理器：在侧边栏用一个控制台管理 Host 上的 MCP
服务与插件清单，并可从国内开源 **魔搭（ModelScope）MCP 广场**安装 MCP 服务（另含私有本地索引与
离线内置精选来源）。

[English](README.md) | 中文

**仓库标签（GitHub topics）：** `dsh` · `dsh-plugin` · `deepseek-harness`

## 功能

插件会在 Web 侧边栏新增 **MCP 管理器** 入口，页面包含四个标签页：

| 标签页 | 能力 |
|---|---|
| **MCP 服务** | 列出每个 MCP 服务的实时状态（已连接、连接中、重连中、已停用、等待凭据、清理失败），通过表单新增 / 编辑 / 启用 / 停用 / 删除服务，测试连接（不影响正在运行的实例），重新连接，并查看每个服务当前提供的工具（名称、描述、参数结构）。 |
| **插件** | 以一次快照展示 Host 插件清单：所有组合包、其声明的插件行、运行阶段、诊断信息与只读原因；可直接启用 / 停用组合包与可寻址的插件行。 |
| **MCP 市场** | 搜索国内开源 MCP 市场、查看条目详情并安装到当前配置档。默认来源是魔搭 MCP 广场；另含自建本地 JSON 索引与离线精选列表。 |
| **配置文件** | 以 YAML（或 JSON）直接编辑内置 MCP 管理器的 `servers` 映射，并通过 Host 配置编辑器保存，配置档 patch 仍是唯一事实来源。 |

插件不重复实现管理逻辑，而是读取并驱动 Host 已有服务：`@deepseek-ai/dsh-mcp-manager`
（`ctx.mcpManager`）、设置与配置编辑器（`ctx.settings`、`ctx.configEditor`）、插件管理器
（`ctx.pluginManager`）以及实时工具注册表（`ctx.tools`）。配置写入复用内置配置界面同一套按路径
寻址的设置编辑，因此一次修改不会重写无关或继承来的服务条目。

## 环境要求

- 挂载内置 MCP 管理器行（`@deepseek-ai/dsh-mcp-manager`）的 DSH Web / 桌面配置档；标准 Web 与桌面
  组合包已将它作为 `mcp-manager` 行挂载。
- 配置档中的设置与配置编辑器行（`@deepseek-ai/dsh-settings`、`@deepseek-ai/dsh-config-editor`），
  base 组合包已提供。
- 已在 Windows 桌面的 DSH `0.2.2-rc.5` 上验证。其他表面可能不显示该侧边栏入口。

缺少服务不会导致插件激活失败——这里指插件**读取**的服务：MCP 管理器、设置、配置编辑器、插件
管理器与工具注册表都是可选的；面板会说明缺失项并保留仍可工作的部分（例如仍会列出由插件注册的
MCP 服务）。只有两个服务是必需的：注册 JSON 路由的 Web 连接与工具注册表，标准 Web 与桌面组合包
都会提供。

## 安装

### 从 npm 安装

已发布的包名是 **`@crazynet/dsh-mcp-manager`**
（<https://www.npmjs.com/package/@crazynet/dsh-mcp-manager>）。npm 上未加 scope 的
`dsh-mcp-manager` 属于另一个不相关的 DSH 插件，因此本仓库固定使用 `@crazynet` scope 发布。

打开 **设置 → 插件**，选择 **添加插件**，填写 `@crazynet/dsh-mcp-manager`（或固定精确版本
`@crazynet/dsh-mcp-manager@0.1.0`）。插件列表会出现 `@crazynet/dsh-mcp-manager` 组合包行，页面
重新加载后侧边栏出现 **MCP 管理器** 入口。

### 从本地目录安装

选择 **添加插件** 并指向本目录（本地目录安装），或用 DSH 插件管理器安装本目录
（`install_bundle` 指向本包目录），然后刷新页面。`package.json` 中的 `dsh.client` 声明会让 Web
壳加载 `client.js`，不需要额外构建步骤。

### 开发调试

```bash
npm run check   # 语法、清单/资源校验、单元测试
```

## 使用说明

### MCP 服务

- **添加 MCP** 打开条目表单，选择传输方式：
  - `stdio`：运行本地命令（`command`、每行一个参数、可选的 `KEY=VALUE` 环境变量、可选工作目录）。
  - `streamable-http`：连接远程端点（`url` 与可选的 `KEY: VALUE` 请求头）。
  - 密钥请使用管理器的 `${credential:名称}` 模板，由 Host 凭据服务解析，避免明文写入配置。
- **测试连接** 会临时连接并读取工具列表，不重启正在运行的实例；失败时显示阶段（`connect` /
  `list`）与清理结果。
- **重新连接** 替换实时实例并重置重连预算。
- **工具** 从 Host 工具注册表读取实时 `mcp__<服务名>__<工具>` schema。离线服务可先做一次连接测试，
  查看其声明的工具名称。
- 开关切换服务持久的 `enabled` 意图：停用会卸载实例但保留条目。由其他插件注册的服务标记为
  **插件注册**，不能在面板中编辑或删除——它们由所属插件的生命周期管理。

### 插件

**插件** 标签页展示 Host 的某个时间点清单：按组合包分组的插件行，以及全局插件行。切换组合包会
写入配置档的组合包选择；切换可寻址的插件行会把 `disabled` 开关写入配置档 patch。结果会报告
`已应用`、`需要重启生效`、`被更高层覆盖` 或 `修改失败`。插件管理器标记为只读的行（自身管理行、
配置档无法唯一定位的行）显示为禁用的开关并标注只读原因。**打开内置插件页面** 可跳转到完整管理页
执行安装、更新与移除。

### MCP 市场

默认来源是魔搭 MCP 广场（`https://modelscope.cn/mcp`），插件通过 Host 代理其公开 OpenAPI。
搜索、查看详情并安装；安装对话框会填入服务名以及条目声明的环境变量或请求头，保存后在
**MCP 服务** 中展示。

- ModelScope 访问令牌是**可选的**，仅用于读取私有条目或托管部署没有静态安装命令的服务。令牌按次
  从页面传给 Host，只用于本次请求，不会持久化到磁盘；市场标签页打开期间会保留在浏览器内存中。
- 详情中带 `server_config` 的条目可直接安装（stdio 的 `npx`/`node` 命令或远程 URL）。只提供 SSE
  的条目会被拒绝并说明原因：DSH 的 MCP 客户端支持 `stdio` 与 `streamable-http`，不支持 SSE。
  没有静态配置的托管条目会以 `transport_type: streamable_http` 部署到调用者的魔搭账号，并把返回
  端点作为 `streamable-http` 服务加入配置；部署通常在两分钟内完成，期间对话框保持忙碌。
- **本地索引**：在 `<DSH 主目录>/dsh-mcp-manager/market.json` 放置 `market.json` 即可添加私有或团队
  MCP 目录，格式见 [docs/MARKET.zh.md](docs/MARKET.zh.md)。
- **内置精选**：离线小列表（高德地图、百度地图、12306、钉钉、阿里云 CloudOps、AntV 图表、魔搭官方
  入口）在远程市场不可达时保持可用；`uvx` 条目需要本机安装 `uv`。

### 配置文件

**配置文件** 标签页把生效的 `servers` 映射渲染为 YAML，并通过 Host 配置编辑器保存。支持 YAML 或
JSON（根就是服务映射的文档也可接受）；Host 会校验每个条目，过期修订号的写入会被拒绝。它使用的
就是内置配置界面同一个设置命名空间（`mcp-manager`），保存写入配置档 patch，而不是插件私有文件。

## 安全与数据流

- 面板通过 Web 壳同源、已认证的 `/api` 会话访问 Host；Host 通过连接服务注册路由，未认证请求在进入
  处理函数前即被拒绝。
- 市场请求由 Host 进程发往市场公开端点，浏览器不需要跨域访问；除用户主动保存为 MCP 条目外，市场
  数据不会落盘。
- 页面中输入的 ModelScope 令牌只在该次市场请求中传给 Host。插件不记录请求体、不把令牌持久化到
  磁盘（当前浏览器会话内保留在页面内存中），也不回读令牌。
- 用户手填的 MCP 服务配置可能包含明文值；建议使用 `${credential:名称}` 模板，让密钥留在凭据服务中。

## 已知限制

- 面板是 Web 表面；非 Web 的 DSH 表面不渲染。
- MCP 状态来自内置管理器，它没有 OAuth 流程：授权质询会表现为普通连接失败，没有交互式登录。
- 重连与探测是管理器操作；传输清理未确认的服务在 Host 重启前不能替换或探测，面板会禁用这些操作
  并说明需要重启。
- 删除由更低组合层提供的服务只会在用户层将其停用；面板会用提示说明继承条目无法从这里移除。
- 表单保存使用对话框打开时捕获的配置修订号，别处的并发修改会被拒绝并提示，而不是被静默覆盖；
  冲突后会刷新捕获的修订号，因此同一次重试可以成功。配置文件标签页会在当前浏览器会话内保留未保存
  草稿，切换标签页或面板不会丢失。离开面板仍会关闭未保存的添加/编辑对话框并丢弃其中的表单值。
- Host 返回的诊断文本（MCP 客户端错误、插件诊断、市场失败）按原样展示，语言与 Host 产生时一致
  （通常为英文）。
- 插件开关受配置档可寻址性限制：没有唯一 patch 目标的受管行是只读的，且许多修改需要重启才生效。
- 配置编辑器只实现刻意精简的 YAML 子集（块映射、块序列、流式集合、带引号/无引号标量、注释）。
  锚点、标签、多文档流与块标量会带行号报错，而不是被误读。
- 魔搭 MCP 搜索 API 限制 `page_number × page_size` 不超过 100，市场页在该浏览窗口处停止翻页，
  并提示用搜索精确查找。
- 市场只接入魔搭（ModelScope）。其他国内平台因许可、接口稳定性或信任原因未接入，原因见
  [docs/MARKET.zh.md](docs/MARKET.zh.md)。
- 市场条目是第三方内容；安装前请核对其文档、许可证与所需凭据。

## 开发

```bash
npm test          # 单元测试：Host 路由（模拟 Host 服务）、市场适配器（stub fetch）、
                  # YAML 子集、条目归一化、客户端模块（vm）
npm run check     # node --check + 清单/资源校验 + 测试
python3 scripts/build_zip.py   # dist/dsh-mcp-manager-v<版本>.zip（POSIX 路径的发布包）
```

CI 会在每次 push 与 pull request 时运行 `npm run check` 并构建发布 zip；推送 `v<版本>` 标签会创建
GitHub Release，附件为 `dsh-mcp-manager-v<版本>.zip`。

目录结构：

| 路径 | 作用 |
|---|---|
| `index.js` | Host 插件：通过 `ctx.connection.fetch` 注册 JSON API |
| `client.js` | 浏览器产物：侧边栏入口与管理页（`window.__ModuleLoader__`） |
| `lib/routes.js` | JSON API 处理函数与路由注册 |
| `lib/state.js` | MCP 舰队/配置投影与设置写入 |
| `lib/plugins.js` | 插件清单投影与启停修改 |
| `lib/market.js` | 市场来源注册、归一化、本地索引与安装条目 |
| `lib/modelscope.js` | 魔搭 OpenAPI 适配器（搜索、详情、部署） |
| `lib/yaml.js` | 无依赖的 YAML 子集（配置编辑器使用） |
| `lib/entries.js` | 服务条目归一化与配置 diff |
| `lib/tools.js` | 从 `ctx.tools` 投影实时 MCP 工具 schema |
| `scripts/validate.mjs` | 静态清单/资源校验 |
| `scripts/build_zip.py` | 发布 zip 构建器（POSIX 条目路径、包根目录） |
| `tests/` | 单元测试（`node --test`） |

无运行时依赖。Host 半只导入 Node 内置模块与本地模块；浏览器半只从壳的模块表导入 React，不导入
任何 Harness 客户端包。

## 仓库标签

GitHub topics：`dsh` · `dsh-plugin` · `deepseek-harness` · `mcp` · `mcp-manager` · `mcp-market` ·
`model-context-protocol` · `modelscope`。

（同样的标识也列在 `package.json` 的 `keywords` 中。）

## 许可证

Apache-2.0，见 [LICENSE](LICENSE)。维护者：Zmang-Tech。
