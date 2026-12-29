window.__ModuleLoader__.load({
  id: 'dsh-mcp-store',
  factory(require) {
    'use strict'
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useMemo, useRef } = React

    const NS = 'mcpStore'
    const PANEL_ID = 'mcp-store'
    const API = '/api/mcp-store'
    const POLL_MS = 4000
    const TOAST_MS = 4200
    const DOCS_URL = 'https://github.com/Zmang-Tech/dsh-mcp-store#readme'

    /**
     * Panel state that survives the main-slot unmount when the user switches to
     * the Conversation or another panel: the active tab and an unsaved
     * configuration draft. It is page-memory only and never written to disk.
     */
    const persistent = { tab: 'servers', configDraft: null }

    // ── dictionaries ────────────────────────────────────────────────────────
    const ZH = {
      'panel.label': 'MCP 商店',
      'app.title': 'MCP 商店',
      'app.subtitle': '统一管理 MCP 服务、插件与国内开源 MCP 市场',
      'app.refresh': '刷新',
      'app.loading': '加载中…',
      'app.error': '错误',
      'app.copy': '复制',
      'app.close': '关闭',
      'app.cancel': '取消',
      'app.save': '保存',
      'app.saving': '保存中…',
      'app.delete': '删除',
      'app.edit': '编辑',
      'app.retry': '重试',
      'app.search': '搜索',
      'app.all': '全部',
      'app.none': '无',
      'app.enabled': '已启用',
      'app.disabled': '已停用',
      'app.yes': '是',
      'app.no': '否',
      'app.pluginVersion': '插件 v{version}',
      'app.docs': '文档',
      'app.docsHint': '打开插件文档',

      'tab.servers': 'MCP 服务',
      'tab.plugins': '插件',
      'tab.market': 'MCP 市场',
      'tab.config': '配置文件',

      'summary.connected': '已连接 {count}',
      'summary.connecting': '连接中 {count}',
      'summary.failed': '异常 {count}',
      'summary.disabled': '停用 {count}',
      'summary.other': '其他 {count}',
      'summary.total': '共 {count}',

      'servers.add': '添加 MCP',
      'servers.empty': '还没有配置 MCP 服务。点击「添加 MCP」手动添加，或从「MCP 市场」安装一个。',
      'servers.search': '搜索名称、命令或地址…',
      'servers.showDisabled': '显示已停用',
      'servers.test': '测试连接',
      'servers.testing': '测试中…',
      'servers.restart': '重新连接',
      'servers.restarting': '重连中…',
      'servers.deleteConfirm': '再次点击确认删除',
      'servers.openConfig': '配置文件编辑器',
      'servers.tools': '工具 ({count})',
      'servers.toolsEmpty': '当前没有已注册的工具。连接成功后此处会列出该 MCP 提供的工具。',
      'servers.toolsLoading': '正在读取工具…',
      'servers.toolsError': '读取工具失败：{message}',
      'servers.parameters': '参数结构',
      'servers.noDescription': '（无描述）',
      'servers.rawName': '原始名称',
      'servers.probeTitle': '连接测试结果',
      'servers.probeOk': '连接成功',
      'servers.probeFail': '连接失败',
      'servers.probeStage': '失败阶段：{stage}',
      'servers.probeServer': '服务端：{name} {version}',
      'servers.probeTools': '发现 {count} 个工具',
      'servers.probeDuration': '耗时 {ms} ms',
      'servers.probeClose': '关闭确认：{value}',
      'servers.probeCleanup': '清理错误：{message}',
      'servers.probeTruncated': '（工具列表已截断）',
      'servers.probeHint': '测试连接会临时连接服务器并读取工具列表，不影响正在运行的服务。',
      'servers.serverLabel': '服务端',
      'servers.toolsLabel': '工具',
      'servers.durationLabel': '耗时',
      'servers.closeLabel': '关闭确认',
      'servers.stageLabel': '阶段',
      'servers.source.user': '配置',
      'servers.source.inherited': '继承',
      'servers.source.registered': '插件注册',
      'servers.registeredHint': '该服务由已安装插件注册，不能在此编辑或删除。',
      'servers.status.connected': '已连接',
      'servers.status.connecting': '连接中',
      'servers.status.reconnecting': '重连中',
      'servers.status.disabled': '已停用',
      'servers.status.waitingCredentials': '等待凭据',
      'servers.status.closed': '已关闭',
      'servers.status.failedLoad': '加载失败',
      'servers.status.failedCleanup': '清理失败',
      'servers.status.failedGaveUp': '已放弃连接',
      'servers.status.failedReconnectDisabled': '连接中断',
      'servers.status.failedUnclosed': '连接未关闭',
      'servers.status.failed': '失败',
      'servers.status.unknown': '未知',
      'servers.timeConnected': '连接于 {time}',
      'servers.timeNextRetry': '下次重试 {time}',
      'servers.attempt': '尝试 {attempt}/{max}',
      'servers.attemptOnly': '第 {attempt} 次尝试',
      'servers.managerUnavailable': 'MCP 管理器服务不可用：当前配置档没有挂载 mcp-manager 行，或该行尚未启动。启用内置 MCP 管理器行后即可管理服务。',
      'servers.cleanupHint': '传输清理未确认：需要重启 DeepSeek Harness 后才能重新连接或测试该服务。',
      'servers.reconnectDisabled': '该服务已停用，重新连接不会启动实例；请先启用。',
      'servers.noMatch': '没有匹配的服务。',
      'servers.hiddenByFilter': '当前筛选隐藏了所有服务。',
      'servers.toolsRefresh': '刷新工具列表',
      'servers.closePanel': '关闭面板',
      'servers.deleteConfirmName': '删除 {name}？',
      'servers.filterClear': '清除筛选',

      'form.addTitle': '添加 MCP 服务',
      'form.editTitle': '编辑 MCP 服务',
      'form.name': '服务名称',
      'form.nameHint': '用作工具前缀 mcp__<名称>__，仅限字母、数字、下划线和连字符，最多 32 个字符。',
      'form.transport': '传输方式',
      'form.transport.stdio': '本地进程（stdio）',
      'form.transport.http': '远程 HTTP（streamable-http）',
      'form.command': '命令',
      'form.commandPlaceholder': '例如 npx、node、uvx',
      'form.args': '参数（每行一个）',
      'form.env': '环境变量（每行 KEY=VALUE）',
      'form.envHint': '需要密钥时使用 ${credential:名称} 模板引用凭据，不要直接写入明文。',
      'form.cwd': '工作目录（可选）',
      'form.url': '服务地址',
      'form.headers': '请求头（每行 KEY: VALUE）',
      'form.enabled': '保存后立即启用',
      'form.advanced': '高级设置',
      'form.startupTimeout': '启动超时（毫秒）',
      'form.toolTimeout': '工具调用超时（毫秒，可选）',
      'form.closeTimeout': '关闭超时（毫秒，可选）',
      'form.invalidName': '服务名称不合法',
      'form.invalidEnv': '环境变量格式应为 KEY=VALUE',
      'form.invalidHeader': '请求头格式应为 KEY: VALUE',
      'form.nameTaken': '已存在同名服务',
      'form.commandRequired': '请填写命令',
      'form.urlRequired': '请填写服务地址',

      'plugins.title': '插件与组合包',
      'plugins.subtitle': 'Host 当前的插件清单与组合包；开关会写入当前配置档。',
      'plugins.openBuiltin': '打开内置插件页面',
      'plugins.summary.plugins': '插件行',
      'plugins.summary.active': '运行中',
      'plugins.summary.failed': '失败',
      'plugins.summary.disabled': '已停用',
      'plugins.summary.bundles': '组合包',
      'plugins.search': '搜索插件或组合包…',
      'plugins.enable': '启用',
      'plugins.disable': '停用',
      'plugins.bundles': '组合包',
      'plugins.rows': '全局插件行',
      'plugins.empty': 'Host 没有报告任何插件。',
      'plugins.noMatch': '没有匹配的插件或组合包。',
      'plugins.retry': '重试',
      'plugins.unavailable': '当前部署不支持插件管理：{message}',
      'plugins.rowCount': '{count} 个插件行',
      'plugins.readOnly': '只读：{reason}',
      'plugins.readOnly.management-required': '由插件管理器自身管理',
      'plugins.readOnly.unaddressable': '无法在配置档中唯一定位',
      'plugins.phase.pending': '等待加载',
      'plugins.phase.loading': '加载中',
      'plugins.phase.active': '运行中',
      'plugins.phase.failed': '失败',
      'plugins.phase.unloading': '卸载中',
      'plugins.phase.none': '未运行',
      'plugins.bundle.enabled': '已启用',
      'plugins.bundle.installed': '已安装',
      'plugins.bundle.official': '官方',
      'plugins.bundle.optional': '可选',
      'plugins.bundle.missing': '未安装',
      'plugins.change.applied': '已应用',
      'plugins.change.restart': '需要重启生效',
      'plugins.change.overridden': '被更高层覆盖',
      'plugins.change.failed': '修改失败',

      'market.title': 'MCP 市场',
      'market.subtitle': '从国内开源 MCP 市场查找并安装 MCP 服务，安装后写入当前配置档。',
      'market.source': '市场来源',
      'market.search': '搜索 MCP 服务…',
      'market.searchAction': '搜索',
      'market.results': '共 {count} 个结果',
      'market.empty': '没有匹配的 MCP 服务。',
      'market.degraded': '无法访问远程市场，已回退到内置精选：{message}',
      'market.install': '安装',
      'market.installing': '安装中…',
      'market.overwrite': '覆盖安装',
      'market.retry': '重试',
      'market.detail': '详情',
      'market.installed': '已安装为 {name}',
      'market.installTitle': '安装 MCP 服务',
      'market.serverName': '服务名称',
      'market.envRequired': '该服务需要以下配置',
      'market.headersRequired': '该服务需要以下请求头',
      'market.homepage': '主页',
      'market.repository': '仓库',
      'market.license': '许可证',
      'market.publisher': '提供方',
      'market.transport': '传输方式',
      'market.installCommand': '安装命令',
      'market.installEndpoint': '服务地址',
      'market.notInstallable': '该条目仅提供来源链接，请前往市场页面查看安装方式。',
      'market.localTitle': '本地索引',
      'market.localHint': '在 {path} 放置 market.json 即可添加自建 MCP 目录。示例：',
      'market.localMissing': '尚未找到本地索引文件：{path}',
      'market.loading': '正在读取市场…',
      'market.prev': '上一页',
      'market.next': '下一页',
      'market.page': '第 {page} 页',
      'market.attribution': '数据来源与许可遵循各市场与服务提供方的说明。',
      'market.token': 'ModelScope 访问令牌（可选）',
      'market.tokenHint': '仅在读取私有条目或托管部署时使用，不会保存到磁盘。',
      'market.deployNeedsToken': '该服务需要先在 ModelScope 托管部署，请填写 ModelScope 访问令牌。',
      'market.deployConsent': '托管部署会在你的 ModelScope 账号下创建资源，并遵循魔搭服务条款；部署最长约 2 分钟。',
      'market.browseLimit': 'ModelScope 单次浏览最多返回 100 条，请用搜索缩小范围。',
      'market.overwriteConfirm': '已存在同名服务，再次点击「安装」将覆盖它。',
      'market.requiredMissing': '请填写必填项：{fields}',
      'market.verified': '已认证',
      'market.trustNote': '市场条目为第三方内容；安装前请核对来源、许可证与凭据用途。',
      'market.secretHint': '密钥类字段会以明文写入本地 MCP 配置；如需引用凭据服务，请安装后在编辑表单中改用 ${credential:名称} 模板。',

      'config.title': 'MCP 配置文件',
      'config.subtitle': '直接编辑当前配置档中 MCP 服务的 YAML/JSON 映射；保存会经过 Host 配置校验后写入。',
      'config.namespace': '配置命名空间',
      'config.revision': '修订号',
      'config.path': '配置档文件',
      'config.servers': '{count} 个服务',
      'config.serverCount': '服务数量',
      'config.load': '重新载入',
      'config.reloadConfirm': '确认重新载入',
      'config.apply': '校验并保存',
      'config.applying': '保存中…',
      'config.applied': '配置已保存',
      'config.unchanged': '没有检测到改动',
      'config.dirty': '有未保存的改动',
      'config.notes': '提示',
      'config.parseError': '配置保存失败：{message}',
      'config.conflict': '配置已在别处修改，请重新载入并核对后再保存。',
      'config.dirtyReload': '有未保存的改动，重新载入会丢弃它们。再次点击「重新载入」确认。',
      'config.hint': '也可以粘贴 JSON（以 { 开头）。服务名必须匹配 [A-Za-z0-9_-]{1,32}，Host 会在保存时校验每个条目。',
      'config.unavailable': '无法读取 MCP 配置：{message}',
      'config.loading': '正在读取配置…',
      'config.savedAt': '上次保存：{time}',

      'toast.refreshed': '已刷新',
      'toast.copied': '已复制到剪贴板',
      'toast.actionFailed': '操作失败：{message}',
      'toast.stateError': '无法读取 Host 状态：{message}',
      'toast.conflict': '配置已在别处修改，已刷新，请核对后重试。',
      'toast.saved': '已保存',
      'toast.deleted': '已删除 {name}',
      'toast.restarted': '已重新连接 {name}',
      'toast.pluginChanged': '插件状态已更新',
      'toast.marketInstalled': '已安装 {name}',
    }

    const EN = {
      'panel.label': 'MCP Store',
      'app.title': 'MCP Store',
      'app.subtitle': 'Manage MCP servers, plugins, and Chinese open-source MCP markets in one place',
      'app.refresh': 'Refresh',
      'app.loading': 'Loading…',
      'app.error': 'Error',
      'app.copy': 'Copy',
      'app.close': 'Close',
      'app.cancel': 'Cancel',
      'app.save': 'Save',
      'app.saving': 'Saving…',
      'app.delete': 'Delete',
      'app.edit': 'Edit',
      'app.retry': 'Retry',
      'app.search': 'Search',
      'app.all': 'All',
      'app.none': 'None',
      'app.enabled': 'Enabled',
      'app.disabled': 'Disabled',
      'app.yes': 'Yes',
      'app.no': 'No',
      'app.pluginVersion': 'plugin v{version}',
      'app.docs': 'Docs',
      'app.docsHint': 'Open the plugin documentation',

      'tab.servers': 'MCP servers',
      'tab.plugins': 'Plugins',
      'tab.market': 'MCP market',
      'tab.config': 'Configuration',

      'summary.connected': '{count} connected',
      'summary.connecting': '{count} connecting',
      'summary.failed': '{count} failed',
      'summary.disabled': '{count} disabled',
      'summary.other': '{count} other',
      'summary.total': '{count} total',

      'servers.add': 'Add MCP',
      'servers.empty': 'No MCP servers are configured. Use "Add MCP" for a manual entry, or install one from the MCP market.',
      'servers.search': 'Search name, command, or URL…',
      'servers.showDisabled': 'Show disabled',
      'servers.test': 'Test connection',
      'servers.testing': 'Testing…',
      'servers.restart': 'Reconnect',
      'servers.restarting': 'Reconnecting…',
      'servers.deleteConfirm': 'Click again to delete',
      'servers.openConfig': 'Configuration editor',
      'servers.tools': 'Tools ({count})',
      'servers.toolsEmpty': 'No tools are registered right now. Tools appear here after the server connects.',
      'servers.toolsLoading': 'Loading tools…',
      'servers.toolsError': 'Could not read tools: {message}',
      'servers.parameters': 'Parameter schema',
      'servers.noDescription': '(no description)',
      'servers.rawName': 'Raw name',
      'servers.probeTitle': 'Connection test result',
      'servers.probeOk': 'Connection succeeded',
      'servers.probeFail': 'Connection failed',
      'servers.probeStage': 'Failed stage: {stage}',
      'servers.probeServer': 'Server: {name} {version}',
      'servers.probeTools': '{count} tools discovered',
      'servers.probeDuration': 'Took {ms} ms',
      'servers.probeClose': 'Close confirmed: {value}',
      'servers.probeCleanup': 'Cleanup error: {message}',
      'servers.probeTruncated': '(tool list truncated)',
      'servers.probeHint': 'A test connects temporarily and lists tools without touching the running server.',
      'servers.serverLabel': 'Server',
      'servers.toolsLabel': 'Tools',
      'servers.durationLabel': 'Duration',
      'servers.closeLabel': 'Close confirmed',
      'servers.stageLabel': 'Stage',
      'servers.source.user': 'Configured',
      'servers.source.inherited': 'Inherited',
      'servers.source.registered': 'Plugin',
      'servers.registeredHint': 'This server is registered by an installed plugin and cannot be edited or removed here.',
      'servers.status.connected': 'Connected',
      'servers.status.connecting': 'Connecting',
      'servers.status.reconnecting': 'Reconnecting',
      'servers.status.disabled': 'Disabled',
      'servers.status.waitingCredentials': 'Waiting for credentials',
      'servers.status.closed': 'Closed',
      'servers.status.failedLoad': 'Load failed',
      'servers.status.failedCleanup': 'Cleanup failed',
      'servers.status.failedGaveUp': 'Gave up',
      'servers.status.failedReconnectDisabled': 'Disconnected',
      'servers.status.failedUnclosed': 'Unclosed transport',
      'servers.status.failed': 'Failed',
      'servers.status.unknown': 'Unknown',
      'servers.timeConnected': 'Connected at {time}',
      'servers.timeNextRetry': 'Next retry {time}',
      'servers.attempt': 'Attempt {attempt}/{max}',
      'servers.attemptOnly': 'Attempt {attempt}',
      'servers.managerUnavailable': 'The MCP manager service is unavailable: this profile does not mount the mcp-manager row, or that row has not started. Enable the built-in MCP manager row to manage servers here.',
      'servers.cleanupHint': 'Transport cleanup was not confirmed: restart DeepSeek Harness before reconnecting or testing this server.',
      'servers.reconnectDisabled': 'This server is disabled; reconnecting will not start an instance. Enable it first.',
      'servers.noMatch': 'No matching servers.',
      'servers.hiddenByFilter': 'All servers are hidden by the current filter.',
      'servers.toolsRefresh': 'Refresh tools',
      'servers.closePanel': 'Close panel',
      'servers.deleteConfirmName': 'Delete {name}?',
      'servers.filterClear': 'Clear filter',

      'form.addTitle': 'Add MCP server',
      'form.editTitle': 'Edit MCP server',
      'form.name': 'Server name',
      'form.nameHint': 'Used as the mcp__<name>__ tool prefix; letters, digits, underscore, and hyphen only, up to 32 characters.',
      'form.transport': 'Transport',
      'form.transport.stdio': 'Local process (stdio)',
      'form.transport.http': 'Remote HTTP (streamable-http)',
      'form.command': 'Command',
      'form.commandPlaceholder': 'For example npx, node, uvx',
      'form.args': 'Arguments (one per line)',
      'form.env': 'Environment variables (KEY=VALUE per line)',
      'form.envHint': 'For secrets use the ${credential:NAME} template instead of plaintext values.',
      'form.cwd': 'Working directory (optional)',
      'form.url': 'Endpoint URL',
      'form.headers': 'Headers (KEY: VALUE per line)',
      'form.enabled': 'Enable after saving',
      'form.advanced': 'Advanced',
      'form.startupTimeout': 'Startup timeout (ms)',
      'form.toolTimeout': 'Tool-call timeout (ms, optional)',
      'form.closeTimeout': 'Close timeout (ms, optional)',
      'form.invalidName': 'Invalid server name',
      'form.invalidEnv': 'Environment variables must use KEY=VALUE',
      'form.invalidHeader': 'Headers must use KEY: VALUE',
      'form.nameTaken': 'A server with this name already exists',
      'form.commandRequired': 'A command is required',
      'form.urlRequired': 'An endpoint URL is required',

      'plugins.title': 'Plugins and bundles',
      'plugins.subtitle': 'The Host plugin inventory and bundles; toggles write to the current profile.',
      'plugins.openBuiltin': 'Open built-in Plugins page',
      'plugins.summary.plugins': 'Plugin rows',
      'plugins.summary.active': 'Active',
      'plugins.summary.failed': 'Failed',
      'plugins.summary.disabled': 'Disabled',
      'plugins.summary.bundles': 'Bundles',
      'plugins.search': 'Search plugins or bundles…',
      'plugins.enable': 'Enable',
      'plugins.disable': 'Disable',
      'plugins.bundles': 'Bundles',
      'plugins.rows': 'Global plugin rows',
      'plugins.empty': 'The Host reported no plugins.',
      'plugins.noMatch': 'No matching plugins or bundles.',
      'plugins.retry': 'Retry',
      'plugins.unavailable': 'Plugin management is unavailable here: {message}',
      'plugins.rowCount': '{count} plugin rows',
      'plugins.readOnly': 'Read-only: {reason}',
      'plugins.readOnly.management-required': 'managed by the plugin manager itself',
      'plugins.readOnly.unaddressable': 'not uniquely addressable in the profile',
      'plugins.phase.pending': 'Pending',
      'plugins.phase.loading': 'Loading',
      'plugins.phase.active': 'Active',
      'plugins.phase.failed': 'Failed',
      'plugins.phase.unloading': 'Unloading',
      'plugins.phase.none': 'Not running',
      'plugins.bundle.enabled': 'Enabled',
      'plugins.bundle.installed': 'Installed',
      'plugins.bundle.official': 'Official',
      'plugins.bundle.optional': 'Optional',
      'plugins.bundle.missing': 'Not installed',
      'plugins.change.applied': 'Applied',
      'plugins.change.restart': 'Restart required',
      'plugins.change.overridden': 'Overridden by a higher layer',
      'plugins.change.failed': 'Change failed',

      'market.title': 'MCP market',
      'market.subtitle': 'Find and install MCP servers from Chinese open-source markets; installs are written to the current profile.',
      'market.source': 'Market source',
      'market.search': 'Search MCP servers…',
      'market.searchAction': 'Search',
      'market.results': '{count} results',
      'market.empty': 'No matching MCP servers.',
      'market.degraded': 'The remote market is unreachable; showing the built-in fallback: {message}',
      'market.install': 'Install',
      'market.installing': 'Installing…',
      'market.overwrite': 'Replace',
      'market.retry': 'Retry',
      'market.detail': 'Details',
      'market.installed': 'Installed as {name}',
      'market.installTitle': 'Install MCP server',
      'market.serverName': 'Server name',
      'market.envRequired': 'This server needs the following settings',
      'market.headersRequired': 'This server needs the following headers',
      'market.homepage': 'Homepage',
      'market.repository': 'Repository',
      'market.license': 'License',
      'market.publisher': 'Publisher',
      'market.transport': 'Transport',
      'market.installCommand': 'Install command',
      'market.installEndpoint': 'Endpoint',
      'market.notInstallable': 'This entry only links to the market source; see the market page for installation steps.',
      'market.localTitle': 'Local index',
      'market.localHint': 'Place market.json at {path} to add a private MCP catalog. Example:',
      'market.localMissing': 'No local index file found at {path}',
      'market.loading': 'Loading market…',
      'market.prev': 'Previous',
      'market.next': 'Next',
      'market.page': 'Page {page}',
      'market.attribution': 'Data and licenses follow each market and provider notice.',
      'market.token': 'ModelScope access token (optional)',
      'market.tokenHint': 'Used only for private detail reads or hosted deployments; never saved to disk.',
      'market.deployNeedsToken': 'This server must be hosted on ModelScope first; enter a ModelScope access token.',
      'market.deployConsent': 'Hosting creates a resource under your ModelScope account and is subject to ModelScope\'s terms; a deployment can take up to about two minutes.',
      'market.browseLimit': 'ModelScope returns at most 100 browseable results per query; refine the search to narrow it down.',
      'market.overwriteConfirm': 'A server with this name already exists; press Install again to replace it.',
      'market.requiredMissing': 'Fill in the required fields: {fields}',
      'market.verified': 'Verified',
      'market.trustNote': 'Market entries are third-party content; review the source, license, and credential use before installing.',
      'market.secretHint': 'Secret-like fields are written as plaintext into the local MCP configuration; after installing, edit the entry to use the ${credential:NAME} template instead.',

      'config.title': 'MCP configuration',
      'config.subtitle': 'Edit the MCP server mapping of the current profile as YAML/JSON; saving validates and writes through the Host configuration editor.',
      'config.namespace': 'Namespace',
      'config.revision': 'Revision',
      'config.path': 'Profile patch',
      'config.servers': '{count} servers',
      'config.serverCount': 'Servers',
      'config.load': 'Reload',
      'config.reloadConfirm': 'Reload anyway',
      'config.apply': 'Validate and save',
      'config.applying': 'Saving…',
      'config.applied': 'Configuration saved',
      'config.unchanged': 'No changes detected',
      'config.dirty': 'Unsaved changes',
      'config.notes': 'Notes',
      'config.parseError': 'Configuration save failed: {message}',
      'config.conflict': 'The configuration changed elsewhere; reload and review before saving again.',
      'config.dirtyReload': 'You have unsaved changes; reloading discards them. Press Reload again to confirm.',
      'config.hint': 'JSON is accepted too (starting with {). Server names must match [A-Za-z0-9_-]{1,32}; the Host validates every entry on save.',
      'config.unavailable': 'Cannot read MCP configuration: {message}',
      'config.loading': 'Loading configuration…',
      'config.savedAt': 'Last saved: {time}',

      'toast.refreshed': 'Refreshed',
      'toast.copied': 'Copied to clipboard',
      'toast.actionFailed': 'Action failed: {message}',
      'toast.stateError': 'Could not read Host state: {message}',
      'toast.conflict': 'The configuration changed elsewhere and was refreshed; review and retry.',
      'toast.saved': 'Saved',
      'toast.deleted': 'Deleted {name}',
      'toast.restarted': 'Reconnected {name}',
      'toast.pluginChanged': 'Plugin state updated',
      'toast.marketInstalled': 'Installed {name}',
    }

    // ── helpers ─────────────────────────────────────────────────────────────
    function translate(dict, key, params) {
      const template = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : key
      if (params === undefined || params === null) return template
      let text = template
      for (const name of Object.keys(params)) text = text.split('{' + name + '}').join(String(params[name]))
      return text
    }

    function interpolate(text, params) {
      if (params === undefined || params === null) return text
      let result = text
      for (const name of Object.keys(params)) result = result.split('{' + name + '}').join(String(params[name]))
      return result
    }

    /** Pick a language entry from a LocalizedText value without a locale service. */
    function pickLocalized(value, language) {
      if (typeof value === 'string') return value
      if (value === null || typeof value !== 'object') return ''
      const lang = String(language || 'zh').toLowerCase()
      const keys = Object.keys(value)
      const preferred = [lang, lang.split('-')[0], 'zh', 'en']
      for (const candidate of preferred) {
        if (typeof value[candidate] === 'string' && value[candidate] !== '') return value[candidate]
      }
      for (const key of keys) if (typeof value[key] === 'string' && value[key] !== '') return value[key]
      return ''
    }

    /** Current document language tag, used for market queries and localization. */
    function currentLanguage() {
      if (typeof document !== 'undefined' && document.documentElement && typeof document.documentElement.lang === 'string') {
        return document.documentElement.lang || 'zh-CN'
      }
      return 'zh-CN'
    }

    const STATUS_TONES = {
      connected: 'ok',
      connecting: 'warn',
      reconnecting: 'warn',
      disabled: 'idle',
      'waiting-credentials': 'warn',
      closed: 'idle',
      'failed:load': 'error',
      'failed:cleanup': 'error',
      'failed:gave-up': 'error',
      'failed:reconnect-disabled': 'error',
      'failed:unclosed-generation': 'error',
    }

    function statusTone(server) {
      return STATUS_TONES[server.statusKey] || (String(server.statusKey).startsWith('failed') ? 'error' : 'idle')
    }

    function statusLabel(t, server) {
      const key = server.statusKey
      if (key === 'connected') return t('servers.status.connected')
      if (key === 'connecting') return t('servers.status.connecting')
      if (key === 'reconnecting') return t('servers.status.reconnecting')
      if (key === 'disabled') return t('servers.status.disabled')
      if (key === 'waiting-credentials') return t('servers.status.waitingCredentials')
      if (key === 'closed') return t('servers.status.closed')
      if (key === 'failed:load') return t('servers.status.failedLoad')
      if (key === 'failed:cleanup') return t('servers.status.failedCleanup')
      if (key === 'failed:gave-up') return t('servers.status.failedGaveUp')
      if (key === 'failed:reconnect-disabled') return t('servers.status.failedReconnectDisabled')
      if (key === 'failed:unclosed-generation') return t('servers.status.failedUnclosed')
      if (key.startsWith('failed')) return t('servers.status.failed')
      return t('servers.status.unknown')
    }

    function statusDetail(t, server) {
      const status = server.status || {}
      if (status.state === 'connected' && typeof status.connectedAt === 'number') {
        return t('servers.timeConnected', { time: new Date(status.connectedAt).toLocaleTimeString() })
      }
      if (status.state === 'reconnecting') {
        const attempt = t('servers.attempt', { attempt: status.attempt || 0, max: status.maxAttempts || 0 })
        return typeof status.nextRetryAtMs === 'number'
          ? attempt + ' · ' + t('servers.timeNextRetry', { time: new Date(status.nextRetryAtMs).toLocaleTimeString() })
          : attempt
      }
      if (status.state === 'connecting' && status.attempt > 0) {
        return t('servers.attemptOnly', { attempt: status.attempt + 1 })
      }
      return ''
    }

    function formatTime(value) {
      return typeof value === 'number' ? new Date(value).toLocaleTimeString() : ''
    }

    /** Keep untrusted market URLs from becoming javascript:/data: links. */
    function safeLink(value) {
      if (typeof value !== 'string' || value.trim() === '') return null
      try {
        const url = new URL(value.trim())
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
        return url.href
      } catch (error) {
        return null
      }
    }

    // ── API ─────────────────────────────────────────────────────────────────
    async function apiRequest(path, options) {
      const opts = options || {}
      const controller = new AbortController()
      const timer = setTimeout(function () { controller.abort() }, opts.timeoutMs || 30000)
      try {
        const headers = { accept: 'application/json' }
        if (opts.body !== undefined) headers['content-type'] = 'application/json'
        const response = await fetch(API + path, {
          method: opts.method || 'GET',
          credentials: 'same-origin',
          headers: headers,
          body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
          signal: controller.signal,
        })
        const text = await response.text()
        let payload = {}
        if (text !== '') {
          try {
            payload = JSON.parse(text)
          } catch (error) {
            const failure = new Error('the Host answered non-JSON data (HTTP ' + String(response.status) + ')')
            failure.code = 'bad-response'
            throw failure
          }
        }
        if (!response.ok || payload.ok !== true) {
          const error = payload && payload.error ? payload.error : {}
          const failure = new Error(typeof error.message === 'string' ? error.message : 'HTTP ' + String(response.status))
          failure.code = typeof error.code === 'string' ? error.code : 'http-' + String(response.status)
          failure.status = response.status
          failure.detail = error.detail
          throw failure
        }
        return payload
      } catch (error) {
        if (error && error.name === 'AbortError') {
          const failure = new Error('the Host request timed out')
          failure.code = 'timeout'
          throw failure
        }
        throw error
      } finally {
        clearTimeout(timer)
      }
    }

    // ── shared controls ─────────────────────────────────────────────────────
    const CSS = [
      '.dshmcp-root { flex: 1 1 auto; height: 100%; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 0 clamp(20px, 4vw, 48px) 56px; box-sizing: border-box; color: var(--dsw-alias-label-primary); }',
      '.dshmcp-page { width: 100%; max-width: 960px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }',
      '.dshmcp-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding-top: 28px; }',
      'html[data-platform="darwin"] .dshmcp-header { padding-top: calc(28px + var(--dsh-frame-top-clearance, 0px)); }',
      '.dshmcp-brand { display: flex; gap: 12px; align-items: flex-start; min-width: 0; }',
      '.dshmcp-logo { width: 40px; height: 40px; flex: none; border-radius: var(--dsw-radius-md, 10px); background: var(--dsw-alias-bg-layer-2); border: 0.5px solid var(--dsw-alias-border-l2); display: flex; align-items: center; justify-content: center; color: var(--dsw-alias-brand-primary); }',
      '.dshmcp-title { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; }',
      '.dshmcp-subtitle { margin: 2px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }',
      '.dshmcp-header-actions { display: flex; align-items: center; gap: 6px; flex: none; }',
      '.dshmcp-icon-btn { appearance: none; border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); width: 28px; height: 28px; border-radius: var(--dsw-radius-sm, 7px); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }',
      '.dshmcp-icon-btn[data-busy="true"] svg { animation: dshmcp-spin 900ms linear infinite; }',
      '@keyframes dshmcp-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }',
      '.dshmcp-summary { display: flex; flex-wrap: wrap; gap: 6px; }',
      '.dshmcp-chip { display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; padding: 2px 9px; font-size: 12px; line-height: 17px; border: 0.5px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); white-space: nowrap; }',
      '.dshmcp-chip[data-tone="ok"] { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }',
      '.dshmcp-chip[data-tone="warn"] { color: var(--dsw-alias-state-warn-label); border-color: var(--dsw-alias-state-warn-secondary); }',
      '.dshmcp-chip[data-tone="error"] { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-secondary); }',
      '.dshmcp-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); flex: none; }',
      '.dshmcp-dot[data-tone="ok"] { background: var(--dsw-alias-state-success-primary); }',
      '.dshmcp-dot[data-tone="warn"] { background: var(--dsw-alias-state-warn-primary); }',
      '.dshmcp-dot[data-tone="error"] { background: var(--dsw-alias-state-error-primary); }',
      '.dshmcp-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--dsw-alias-border-l1); overflow-x: auto; scrollbar-width: none; }',
      '.dshmcp-tab { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; line-height: 18px; padding: 9px 12px 10px; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; }',
      '.dshmcp-tab[data-active="true"] { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-brand-primary); }',
      '.dshmcp-tab-count { font-size: 11px; line-height: 16px; padding: 0 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-tertiary); }',
      '.dshmcp-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.dshmcp-toolbar .dshmcp-grow { flex: 1 1 220px; min-width: 180px; }',
      '.dshmcp-input, .dshmcp-select, .dshmcp-textarea { appearance: none; background: var(--dsw-alias-bg-layer-2); border: 0.5px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 19px; border-radius: var(--dsw-radius-md, 8px); padding: 7px 10px; box-sizing: border-box; width: 100%; }',
      '.dshmcp-input:focus-visible, .dshmcp-select:focus-visible, .dshmcp-textarea:focus-visible { outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px; }',
      '.dshmcp-select { width: auto; min-width: 160px; }',
      '.dshmcp-textarea { min-height: 120px; resize: vertical; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace); font-size: 12px; line-height: 19px; }',
      '.dshmcp-btn { appearance: none; border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border-radius: var(--dsw-radius-md, 8px); padding: 6px 12px; font-size: 13px; line-height: 18px; cursor: pointer; font-family: inherit; display: inline-flex; align-items: center; gap: 6px; }',
      '.dshmcp-btn:disabled { opacity: 0.55; cursor: default; }',
      '.dshmcp-btn[data-variant="primary"] { background: var(--dsw-alias-button-primary-fill); border-color: transparent; color: var(--dsw-alias-label-primary-foreground); }',
      '.dshmcp-btn[data-variant="danger"] { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-secondary); }',
      '.dshmcp-btn[data-size="sm"] { padding: 4px 10px; font-size: 12px; line-height: 18px; border-radius: var(--dsw-radius-sm, 7px); }',
      '.dshmcp-card { background: var(--dsw-alias-bg-layer-1); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 12px); overflow: hidden; }',
      '.dshmcp-card-head { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; }',
      '.dshmcp-card-body { border-top: 0.5px solid var(--dsw-alias-border-l1); padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }',
      '.dshmcp-row-main { flex: 1 1 auto; min-width: 0; }',
      '.dshmcp-row-name { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 14px; line-height: 20px; font-weight: 600; }',
      '.dshmcp-mono { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace); font-size: 12px; }',
      '.dshmcp-target { margin-top: 3px; color: var(--dsw-alias-label-tertiary); font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace); font-size: 11px; line-height: 17px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.dshmcp-detail { margin-top: 3px; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 17px; overflow-wrap: anywhere; }',
      '.dshmcp-actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; justify-content: flex-end; flex: none; }',
      '.dshmcp-subtabs { display: flex; gap: 4px; flex-wrap: wrap; }',
      '.dshmcp-subtab { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 16px; padding: 4px 8px; border-radius: var(--dsw-radius-xs, 5px); cursor: pointer; }',
      '.dshmcp-subtab[data-active="true"] { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }',
      '.dshmcp-tool-row { border-top: 0.5px solid var(--dsw-alias-border-l1); padding: 8px 0; }',
      '.dshmcp-tool-row:first-of-type { border-top: 0; }',
      '.dshmcp-tool-name { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace); font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }',
      '.dshmcp-tool-desc { margin-top: 2px; font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }',
      '.dshmcp-pre { margin: 0; padding: 10px 12px; border-radius: var(--dsw-radius-md, 8px); border: 0.5px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace); font-size: 11px; line-height: 17px; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 340px; overflow: auto; }',
      '.dshmcp-hint { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }',
      '.dshmcp-error-text { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; white-space: pre-wrap; }',
      '.dshmcp-banner { border: 1px solid var(--dsw-alias-state-warn-primary); color: var(--dsw-alias-state-warn-label); background: var(--dsw-alias-bg-layer-2); border-radius: var(--dsw-radius-md, 8px); padding: 8px 12px; font-size: 12px; line-height: 18px; overflow-wrap: anywhere; white-space: pre-wrap; }',
      '.dshmcp-banner[data-tone="error"] { border-color: var(--dsw-alias-state-error-secondary); color: var(--dsw-alias-state-error-primary); }',
      '.dshmcp-disclosure { cursor: pointer; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; padding: 2px 0; }',
      '.dshmcp-empty { border: 1px dashed var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-lg, 12px); padding: 28px 20px; text-align: center; color: var(--dsw-alias-label-tertiary); font-size: 13px; line-height: 20px; overflow-wrap: anywhere; }',
      '.dshmcp-field { display: flex; flex-direction: column; gap: 4px; }',
      '.dshmcp-field-label { font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-secondary); }',
      '.dshmcp-field-hint { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); }',
      '.dshmcp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px 14px; }',
      '.dshmcp-switch { position: relative; width: 36px; height: 20px; border-radius: 999px; border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-3); cursor: pointer; flex: none; padding: 0; appearance: none; }',
      '.dshmcp-switch[data-on="true"] { background: var(--dsw-alias-state-success-primary); border-color: transparent; }',
      '.dshmcp-switch:disabled { opacity: 0.5; cursor: default; }',
      '.dshmcp-switch:focus-visible { outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }',
      '.dshmcp-switch-knob { position: absolute; top: 1.5px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--dsw-alias-switch-thumb); transition: transform 120ms ease; }',
      '.dshmcp-switch[data-on="true"] .dshmcp-switch-knob { transform: translateX(16px); }',
      '.dshmcp-modal-backdrop { position: fixed; inset: 0; background: var(--dsw-alias-bg-mask-3); display: flex; align-items: center; justify-content: center; padding: 24px; z-index: 60; }',
      '.dshmcp-modal { width: min(640px, 100%); max-height: min(86vh, 900px); display: flex; flex-direction: column; background: var(--dsw-alias-bg-overlay); border: 0.5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-xl, 14px); box-shadow: 0 16px 48px var(--dsw-alias-bg-mask-3); overflow: hidden; }',
      '.dshmcp-modal:focus { outline: none; }',
      '.dshmcp-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); }',
      '.dshmcp-modal-title { margin: 0; font-size: 15px; line-height: 22px; font-weight: 600; }',
      '.dshmcp-modal-body { padding: 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; }',
      '.dshmcp-modal-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 12px 16px; border-top: 0.5px solid var(--dsw-alias-border-l1); }',
      '.dshmcp-kv { display: grid; grid-template-columns: minmax(90px, max-content) 1fr; gap: 6px 14px; font-size: 12px; line-height: 18px; }',
      '.dshmcp-kv-key { color: var(--dsw-alias-label-tertiary); }',
      '.dshmcp-kv-value { color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }',
      '.dshmcp-list { display: flex; flex-direction: column; gap: 8px; }',
      '.dshmcp-market-card { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; }',
      '.dshmcp-market-main { flex: 1 1 auto; min-width: 0; }',
      '.dshmcp-market-name { font-size: 14px; line-height: 20px; font-weight: 600; }',
      '.dshmcp-market-publisher { margin-top: 2px; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); }',
      '.dshmcp-market-desc { margin-top: 5px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }',
      '.dshmcp-tags { margin-top: 6px; display: flex; gap: 4px; flex-wrap: wrap; }',
      '.dshmcp-tag { font-size: 10px; line-height: 15px; padding: 0 5px; border-radius: var(--dsw-radius-xs, 4px); background: var(--dsw-alias-bg-layer-2); border: 0.5px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-tertiary); }',
      '.dshmcp-pager { display: flex; align-items: center; justify-content: flex-end; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-tertiary); }',
      '.dshmcp-toasts { position: fixed; right: 20px; bottom: 24px; display: flex; flex-direction: column; gap: 8px; z-index: 70; max-width: min(360px, calc(100vw - 40px)); }',
      '.dshmcp-toast { min-width: 200px; max-width: 360px; background: var(--dsw-alias-toast-bg); color: var(--dsw-alias-toast-label); border-radius: var(--dsw-radius-md, 8px); padding: 8px 12px; font-size: 12px; line-height: 18px; box-shadow: 0 8px 24px var(--dsw-alias-bg-mask-2); overflow-wrap: anywhere; }',
      '.dshmcp-toast[data-tone="error"] { border-left: 3px solid var(--dsw-alias-state-error-primary); }',
      '.dshmcp-loading { display: flex; align-items: center; justify-content: center; padding: 40px 0; color: var(--dsw-alias-label-tertiary); font-size: 13px; }',
      '.dshmcp-footer { margin-top: 4px; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }',
      '@media (hover: hover) { .dshmcp-icon-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); } .dshmcp-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } .dshmcp-btn[data-variant="primary"]:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); } .dshmcp-tab:hover { color: var(--dsw-alias-label-primary); } }',
      '.dshmcp-btn:active:not(:disabled), .dshmcp-icon-btn:active { background: var(--dsw-alias-interactive-bg-active); }',
      '@media (prefers-reduced-motion: reduce) { .dshmcp-icon-btn[data-busy="true"] svg, .dshmcp-switch-knob { animation: none; transition: none; } }',
      '@media (max-width: 720px) { .dshmcp-root { padding-left: 16px; padding-right: 16px; } .dshmcp-card-head { flex-wrap: wrap; } .dshmcp-actions { justify-content: flex-start; } .dshmcp-page { max-width: none; } }',
    ].join('\n')

    // ── icons ───────────────────────────────────────────────────────────────
    function Icon(props) {
      const size = props.size || 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', style: { display: 'block', flex: 'none' },
      }, props.children)
    }

    function IconRefresh(props) {
      return h(Icon, props,
        h('path', { key: 'a', d: 'M20 11a8 8 0 1 0-2.34 5.66' }),
        h('path', { key: 'b', d: 'M20 4v7h-7' }))
    }

    function IconPlus(props) {
      return h(Icon, props, h('path', { key: 'a', d: 'M12 5v14M5 12h14' }))
    }

    function IconServer(props) {
      return h(Icon, props,
        h('rect', { key: 'a', x: 3, y: 4, width: 18, height: 7, rx: 2 }),
        h('rect', { key: 'b', x: 3, y: 13, width: 18, height: 7, rx: 2 }),
        h('path', { key: 'c', d: 'M7 7.5h.01M7 16.5h.01' }))
    }

    function IconBox(props) {
      return h(Icon, props,
        h('path', { key: 'a', d: 'M12 3 3 7.5v9L12 21l9-4.5v-9L12 3Z' }),
        h('path', { key: 'b', d: 'm3 7.5 9 4.5 9-4.5M12 12v9' }))
    }

    function IconStore(props) {
      return h(Icon, props,
        h('path', { key: 'a', d: 'M4 9h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9Z' }),
        h('path', { key: 'b', d: 'M3 9l2-5h14l2 5M9 9v3a3 3 0 0 0 6 0V9' }))
    }

    function IconFile(props) {
      return h(Icon, props,
        h('path', { key: 'a', d: 'M6 2h8l4 4v16H6V2Z' }),
        h('path', { key: 'b', d: 'M14 2v5h5M9 12h6M9 16h6' }))
    }

    function IconTrash(props) {
      return h(Icon, props,
        h('path', { key: 'a', d: 'M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14' }))
    }

    function IconEdit(props) {
      return h(Icon, props,
        h('path', { key: 'a', d: 'M4 20h4l10-10-4-4L4 16v4Z' }),
        h('path', { key: 'b', d: 'm13 5 4 4' }))
    }

    function IconPlay(props) {
      return h(Icon, props, h('path', { key: 'a', d: 'M7 4l12 8-12 8V4Z' }))
    }

    function IconCheck(props) {
      return h(Icon, props, h('path', { key: 'a', d: 'm4 12 5 5L20 6' }))
    }

    function IconWarning(props) {
      return h(Icon, props,
        h('path', { key: 'a', d: 'M12 3 2 21h20L12 3Z' }),
        h('path', { key: 'b', d: 'M12 9v6M12 18h.01' }))
    }

    function IconSearch(props) {
      return h(Icon, props,
        h('circle', { key: 'a', cx: 11, cy: 11, r: 7 }),
        h('path', { key: 'b', d: 'm16.5 16.5 4.5 4.5' }))
    }

    function IconX(props) {
      return h(Icon, props, h('path', { key: 'a', d: 'M6 6l12 12M18 6 6 18' }))
    }

    function IconExternal(props) {
      return h(Icon, props,
        h('path', { key: 'a', d: 'M14 4h6v6M20 4l-9 9' }),
        h('path', { key: 'b', d: 'M19 14v6H4V5h6' }))
    }

    function IconBook(props) {
      return h(Icon, props,
        h('path', { key: 'a', d: 'M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 1-2-2V5Z' }),
        h('path', { key: 'b', d: 'M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6' }))
    }

    function IconChevron(props) {
      return h(Icon, props, h('path', { key: 'a', d: 'm9 6 6 6-6 6' }))
    }

    function IconCopy(props) {
      return h(Icon, props,
        h('rect', { key: 'a', x: 9, y: 9, width: 11, height: 11, rx: 2 }),
        h('path', { key: 'b', d: 'M5 15V6a2 2 0 0 1 2-2h9' }))
    }

    function IconPlug(props) {
      return h(Icon, props,
        h('path', { key: 'a', d: 'M9 3v5M15 3v5' }),
        h('path', { key: 'b', d: 'M6 8h12v3a6 6 0 0 1-12 0V8Z' }),
        h('path', { key: 'c', d: 'M12 17v4' }))
    }

    /** Sidebar icon for the panel list registration. */
    function SidebarIcon(props) {
      const size = props && props.size ? props.size : 18
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', style: { display: 'block' },
      },
        h('path', { key: 'a', d: 'M9 3v5M15 3v5' }),
        h('path', { key: 'b', d: 'M6 8h12v3a6 6 0 0 1-12 0V8Z' }),
        h('path', { key: 'c', d: 'M12 17v4' }),
        h('circle', { key: 'd', cx: 12, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }))
    }

    function Switch(props) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': props.checked === true ? 'true' : 'false',
        'aria-label': props.label,
        'data-on': props.checked === true ? 'true' : 'false',
        className: 'dshmcp-switch',
        disabled: props.disabled === true,
        onClick: function () { if (props.disabled !== true) props.onChange(props.checked !== true) },
      }, h('span', { className: 'dshmcp-switch-knob' }))
    }

    function IconButton(props) {
      return h('button', {
        type: 'button',
        className: 'dshmcp-icon-btn',
        title: props.title,
        'aria-label': props.title,
        'data-busy': props.busy === true ? 'true' : 'false',
        disabled: props.disabled === true,
        onClick: props.onClick,
      }, props.children)
    }

    function Button(props) {
      return h('button', {
        type: 'button',
        className: 'dshmcp-btn',
        'data-variant': props.variant,
        'data-size': props.size,
        disabled: props.disabled === true,
        title: props.title,
        onClick: props.onClick,
        style: props.style,
      }, props.children)
    }

    function Chip(props) {
      return h('span', { className: 'dshmcp-chip', 'data-tone': props.tone }, props.children)
    }

    function Field(props) {
      return h('label', { className: 'dshmcp-field', style: props.style },
        h('span', { className: 'dshmcp-field-label' }, props.label),
        props.children,
        props.hint ? h('span', { className: 'dshmcp-field-hint' }, props.hint) : null)
    }

    function EmptyState(props) {
      return h('div', { className: 'dshmcp-empty' }, props.children)
    }

    function Spinner(props) {
      return h('div', { className: 'dshmcp-loading' }, props.children || props.t || '…')
    }

    function Modal(props) {
      const backdropRef = useRef(null)
      const boxRef = useRef(null)
      const dismissible = props.dismissible !== false
      useEffect(function () {
        const previous = typeof document !== 'undefined' ? document.activeElement : null
        if (boxRef.current !== null && typeof boxRef.current.focus === 'function') boxRef.current.focus()
        return function () {
          if (previous !== null && typeof previous.focus === 'function') {
            try { previous.focus() } catch (error) { /* focus target gone */ }
          }
        }
      }, [])
      useEffect(function () {
        function focusables() {
          if (boxRef.current === null) return []
          return Array.prototype.slice.call(boxRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
          )).filter(function (node) { return node.offsetParent !== null || node === document.activeElement })
        }
        function onKey(event) {
          if (event.key === 'Escape') {
            if (dismissible) props.onClose()
            return
          }
          if (event.key !== 'Tab') return
          const nodes = focusables()
          if (nodes.length === 0) {
            event.preventDefault()
            return
          }
          const first = nodes[0]
          const last = nodes[nodes.length - 1]
          const active = document.activeElement
          if (event.shiftKey && (active === first || active === boxRef.current)) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && active === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKey)
        return function () { document.removeEventListener('keydown', onKey) }
      }, [dismissible, props.onClose])
      return h('div', {
        className: 'dshmcp-modal-backdrop',
        ref: backdropRef,
        onMouseDown: function (event) { if (event.target === backdropRef.current && dismissible) props.onClose() },
      },
        h('div', {
          className: 'dshmcp-modal',
          ref: boxRef,
          tabIndex: -1,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': props.title,
        },
          h('div', { className: 'dshmcp-modal-head' },
            h('h2', { className: 'dshmcp-modal-title' }, props.title),
            h(IconButton, { title: props.closeLabel || 'Close', disabled: !dismissible, onClick: props.onClose }, h(IconX))),
          h('div', { className: 'dshmcp-modal-body' }, props.children),
          props.footer === undefined ? null : h('div', { className: 'dshmcp-modal-foot' }, props.footer)))
    }

    function Toasts(props) {
      const items = props.items || []
      if (items.length === 0) return null
      return h('div', { className: 'dshmcp-toasts', 'aria-live': 'polite' },
        items.map(function (item) {
          return h('div', {
            key: item.id,
            className: 'dshmcp-toast',
            'data-tone': item.tone,
            role: item.tone === 'error' ? 'alert' : 'status',
          }, item.message)
        }))
    }

    // ── entry form conversion ───────────────────────────────────────────────
    function formatArgs(args) {
      return Array.isArray(args) ? args.join('\n') : ''
    }

    function parseArgs(text) {
      return String(text || '').split(/\r?\n/).map(function (line) { return line.trim() }).filter(function (line) { return line !== '' })
    }

    function parseKeyValueLines(text, separator) {
      const result = {}
      const lines = String(text || '').split(/\r?\n/)
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index].trim()
        if (line === '' || line.charAt(0) === '#') continue
        const at = line.indexOf(separator)
        if (at <= 0) return { error: line }
        const key = line.slice(0, at).trim()
        const value = line.slice(at + 1).trim()
        if (key === '') return { error: line }
        result[key] = value
      }
      return { value: result }
    }

    function formatKeyValueLines(map, separator) {
      if (map === null || typeof map !== 'object') return ''
      return Object.keys(map).map(function (key) { return key + separator + ' ' + String(map[key]) }).join('\n')
    }

    function formatEnv(map) {
      return formatKeyValueLines(map, '=')
    }

    function formatHeaders(map) {
      return formatKeyValueLines(map, ':')
    }

    function entryToDraft(entry) {
      const value = entry !== null && typeof entry === 'object' ? entry : {}
      return {
        transport: value.transport === 'streamable-http' ? 'streamable-http' : 'stdio',
        command: typeof value.command === 'string' ? value.command : '',
        argsText: formatArgs(value.args),
        envText: formatEnv(value.env),
        cwd: typeof value.cwd === 'string' ? value.cwd : '',
        url: typeof value.url === 'string' ? value.url : '',
        headersText: formatHeaders(value.headers),
        enabled: value.enabled !== false,
        startupTimeoutMs: typeof value.startupTimeoutMs === 'number' ? String(value.startupTimeoutMs) : '30000',
        toolCallTimeoutMs: typeof value.toolCallTimeoutMs === 'number' ? String(value.toolCallTimeoutMs) : '',
        closeTimeoutMs: typeof value.closeTimeoutMs === 'number' ? String(value.closeTimeoutMs) : '',
        extra: {
          reconnect: value.reconnect,
          toolCallTimeoutMs: value.toolCallTimeoutMs,
          closeTimeoutMs: value.closeTimeoutMs,
        },
      }
    }

    function buildEntry(draft, t) {
      const entry = { transport: draft.transport }
      if (draft.transport === 'stdio') {
        if (draft.command.trim() === '') throw new Error(t('form.commandRequired'))
        entry.command = draft.command.trim()
        entry.args = parseArgs(draft.argsText)
        const env = parseKeyValueLines(draft.envText, '=')
        if (env.error !== undefined) throw new Error(t('form.invalidEnv') + ': ' + env.error)
        if (Object.keys(env.value).length > 0) entry.env = env.value
        if (draft.cwd.trim() !== '') entry.cwd = draft.cwd.trim()
      } else {
        const url = draft.url.trim()
        if (url === '') throw new Error(t('form.urlRequired'))
        entry.url = url
        const headers = parseKeyValueLines(draft.headersText, ':')
        if (headers.error !== undefined) throw new Error(t('form.invalidHeader') + ': ' + headers.error)
        if (Object.keys(headers.value).length > 0) entry.headers = headers.value
      }
      entry.enabled = draft.enabled === true
      const startup = Number(draft.startupTimeoutMs)
      entry.startupTimeoutMs = Number.isFinite(startup) && startup >= 1 ? Math.trunc(startup) : 30000
      const toolCall = draft.toolCallTimeoutMs === '' ? undefined : Number(draft.toolCallTimeoutMs)
      if (toolCall !== undefined && Number.isFinite(toolCall) && toolCall >= 1) entry.toolCallTimeoutMs = Math.trunc(toolCall)
      const close = draft.closeTimeoutMs === '' ? undefined : Number(draft.closeTimeoutMs)
      if (close !== undefined && Number.isFinite(close) && close >= 1) entry.closeTimeoutMs = Math.trunc(close)
      if (draft.extra && draft.extra.reconnect !== undefined) entry.reconnect = draft.extra.reconnect
      return entry
    }

    // ── server views ────────────────────────────────────────────────────────
    function ProbeResultView(props) {
      const t = props.t
      const result = props.result
      if (result === null || result === undefined) return null
      const close = result.closeConfirmed === true ? t('app.yes') : t('app.no')
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
        h('div', { className: 'dshmcp-row-name' },
          h('span', { className: 'dshmcp-dot', 'data-tone': result.ok === true ? 'ok' : 'error' }),
          h('span', null, result.ok === true ? t('servers.probeOk') : t('servers.probeFail'))),
        result.ok === true
          ? h('div', { className: 'dshmcp-kv' },
            result.serverInfo
              ? h(React.Fragment, null,
                h('span', { className: 'dshmcp-kv-key' }, t('servers.serverLabel')),
            h('span', { className: 'dshmcp-kv-value' }, (result.serverInfo.name || '') + ' ' + (result.serverInfo.version || '')))
              : null,
            h('span', { className: 'dshmcp-kv-key' }, t('servers.toolsLabel')),
            h('span', { className: 'dshmcp-kv-value' },
              t('servers.probeTools', { count: Array.isArray(result.toolNames) ? result.toolNames.length : 0 }) + (result.truncated === true ? ' ' + t('servers.probeTruncated') : '')),
            h('span', { className: 'dshmcp-kv-key' }, t('servers.durationLabel')),
            h('span', { className: 'dshmcp-kv-value' }, t('servers.probeDuration', { ms: result.durationMs || 0 })),
            h('span', { className: 'dshmcp-kv-key' }, t('servers.closeLabel')),
            h('span', { className: 'dshmcp-kv-value' }, t('servers.probeClose', { value: close })))
          : h(React.Fragment, null,
            h('p', { className: 'dshmcp-error-text' }, result.message || ''),
            h('div', { className: 'dshmcp-kv' },
              h('span', { className: 'dshmcp-kv-key' }, t('servers.stageLabel')),
              h('span', { className: 'dshmcp-kv-value' }, result.stage || ''),
              h('span', { className: 'dshmcp-kv-key' }, t('servers.durationLabel')),
              h('span', { className: 'dshmcp-kv-value' }, t('servers.probeDuration', { ms: result.durationMs || 0 })))),
        result.cleanupError !== undefined
          ? h('p', { className: 'dshmcp-error-text' }, t('servers.probeCleanup', { message: result.cleanupError }))
          : null,
        Array.isArray(result.toolNames) && result.toolNames.length > 0
          ? h('pre', { className: 'dshmcp-pre' }, result.toolNames.join('\n'))
          : null)
    }

    function ToolsView(props) {
      const t = props.t
      const state = props.state
      if (state === null) return h('p', { className: 'dshmcp-hint' }, t('servers.toolsLoading'))
      const tools = Array.isArray(state.tools) ? state.tools : []
      if (state.loading === true && tools.length === 0) return h('p', { className: 'dshmcp-hint' }, t('servers.toolsLoading'))
      if (state.error && tools.length === 0) return h('p', { className: 'dshmcp-error-text' }, t('servers.toolsError', { message: state.error }))
      if (tools.length === 0) return h('p', { className: 'dshmcp-hint' }, t('servers.toolsEmpty'))
      return h('div', null,
        state.error ? h('p', { className: 'dshmcp-error-text' }, t('servers.toolsError', { message: state.error })) : null,
        tools.map(function (tool) {
          return h('div', { key: tool.name, className: 'dshmcp-tool-row' },
            h('div', { className: 'dshmcp-tool-name' }, tool.rawName),
            h('div', { className: 'dshmcp-tool-desc' }, tool.description === '' ? t('servers.noDescription') : tool.description),
            h('details', { style: { marginTop: '4px' } },
              h('summary', { className: 'dshmcp-disclosure' }, t('servers.parameters')),
              h('pre', { className: 'dshmcp-pre' }, JSON.stringify(tool.parameters, null, 2))))
        }))
    }

    function ServerCard(props) {
      const t = props.t
      const server = props.server
      const busy = props.busy
      const actionsDisabled = props.actionsDisabled === true
      const [panel, setPanel] = useState(null)
      const [toolsState, setToolsState] = useState(null)
      const [probeState, setProbeState] = useState(null)
      const [confirmDelete, setConfirmDelete] = useState(false)
      const tone = statusTone(server)
      const isRegistered = server.source === 'registered' || server.configured === false
      const deletable = isRegistered !== true
      const isDisabled = server.statusKey === 'disabled'
      const cleanupFailed = server.statusKey === 'failed:cleanup'
      const cleanupFailure = server.status === null || typeof server.status !== 'object'
        ? null
        : server.status.state === 'failed' && server.status.reason === 'cleanup'
          ? server.status.result || {}
          : null

      useEffect(function () {
        if (confirmDelete !== true) return undefined
        const timer = setTimeout(function () { setConfirmDelete(false) }, 4000)
        return function () { clearTimeout(timer) }
      }, [confirmDelete])

      function loadTools() {
        setToolsState(function (previous) {
          return previous === null ? { loading: true } : { loading: true, tools: previous.tools }
        })
        return Promise.resolve(props.onLoadTools(server.name)).then(function (payload) {
          setToolsState({ loading: false, tools: Array.isArray(payload.tools) ? payload.tools : [], error: payload.error })
        }).catch(function (error) {
          setToolsState({ loading: false, tools: [], error: error.message })
        })
      }

      function openTools() {
        if (panel === 'tools') { setPanel(null); return }
        setPanel('tools')
        // The live registry changes with every reconnect; refresh on each open.
        loadTools()
      }

      function runProbe() {
        if (cleanupFailed) return
        setPanel('probe')
        setProbeState({ loading: true })
        Promise.resolve(props.onProbe(server.name)).then(function (result) {
          setProbeState({ loading: false, result: result })
        }).catch(function (error) {
          setProbeState({ loading: false, result: { ok: false, message: error.message, durationMs: 0 } })
        })
      }

      const switchLabel = (server.entry ? server.entry.enabled !== false : server.statusKey !== 'disabled')
        ? t('plugins.disable') + ' ' + server.name
        : t('plugins.enable') + ' ' + server.name
      const testLabel = busy === 'probe' ? t('servers.testing') : t('servers.test')
      const restartLabel = busy === 'server' ? t('servers.restarting') : t('servers.restart')

      return h('div', { className: 'dshmcp-card' },
        h('div', { className: 'dshmcp-card-head' },
          h('span', { className: 'dshmcp-dot', 'data-tone': tone, style: { marginTop: '7px' } }),
          h('div', { className: 'dshmcp-row-main' },
            h('div', { className: 'dshmcp-row-name' },
              h('span', null, server.name),
              h(Chip, { tone: tone }, statusLabel(t, server)),
              server.display && server.display.transport
                ? h(Chip, null, server.display.transport)
                : null,
              h(Chip, null, t('servers.source.' + server.source)),
              server.toolCount > 0 ? h(Chip, null, t('servers.tools', { count: server.toolCount })) : null),
            server.display && server.display.target
              ? h('div', { className: 'dshmcp-target', title: server.display.target }, server.display.target)
              : null,
            statusDetail(t, server)
              ? h('div', { className: 'dshmcp-detail' }, statusDetail(t, server))
              : null,
            server.status && server.status.lastError
              ? h('div', { className: 'dshmcp-detail', style: { color: 'var(--dsw-alias-state-error-primary)' } }, String(server.status.lastError))
              : null,
            cleanupFailed
              ? h('div', { className: 'dshmcp-error-text', style: { marginTop: '3px' } },
                (cleanupFailure && cleanupFailure.cleanupError ? t('servers.probeCleanup', { message: cleanupFailure.cleanupError }) + ' ' : '') + t('servers.cleanupHint'))
              : null,
            isRegistered ? h('div', { className: 'dshmcp-detail' }, t('servers.registeredHint')) : null),
          h('div', { className: 'dshmcp-actions' },
            h(Switch, {
              checked: server.entry ? server.entry.enabled !== false : server.statusKey !== 'disabled',
              disabled: isRegistered || actionsDisabled || busy !== null,
              label: switchLabel,
              onChange: function (next) { props.onToggle(server, next) },
            }),
            h(Button, {
              size: 'sm',
              disabled: actionsDisabled || busy !== null || cleanupFailed,
              onClick: runProbe,
              title: cleanupFailed ? t('servers.cleanupHint') : t('servers.test'),
              'aria-expanded': panel === 'probe' ? 'true' : 'false',
            }, h(IconPlay, { size: 13 }), testLabel),
            h(Button, {
              size: 'sm',
              disabled: actionsDisabled || busy !== null || isRegistered || isDisabled || cleanupFailed,
              onClick: function () { props.onRestart(server) },
              title: isDisabled ? t('servers.reconnectDisabled') : cleanupFailed ? t('servers.cleanupHint') : t('servers.restart'),
            }, h(IconRefresh, { size: 13 }), restartLabel),
            h(Button, {
              size: 'sm',
              onClick: openTools,
              title: t('servers.tools', { count: server.toolCount }),
              'aria-expanded': panel === 'tools' ? 'true' : 'false',
            }, h(IconServer, { size: 13 }), t('servers.tools', { count: server.toolCount })),
            isRegistered ? null : h(Button, { size: 'sm', disabled: actionsDisabled || busy !== null, onClick: function () { props.onEdit(server) } }, h(IconEdit, { size: 13 }), t('app.edit')),
            deletable
              ? h(Button, {
                size: 'sm',
                variant: 'danger',
                disabled: actionsDisabled || busy !== null,
                onClick: function () {
                  if (!confirmDelete) { setConfirmDelete(true); return }
                  setConfirmDelete(false)
                  props.onDelete(server)
                },
              }, h(IconTrash, { size: 13 }), confirmDelete ? t('servers.deleteConfirmName', { name: server.name }) : t('app.delete'))
              : null)),
        panel === null ? null : h('div', { className: 'dshmcp-card-body' },
          panel === 'tools'
            ? h(React.Fragment, null,
              h('div', { className: 'dshmcp-toolbar' },
                h('div', { className: 'dshmcp-grow' }),
                h(Button, { size: 'sm', disabled: toolsState !== null && toolsState.loading === true, onClick: loadTools }, h(IconRefresh, { size: 13 }), t('servers.toolsRefresh'))),
              h(ToolsView, { t: t, state: toolsState }),
              server.entry
                ? h('details', null,
                  h('summary', { className: 'dshmcp-disclosure' }, 'JSON'),
                  h('pre', { className: 'dshmcp-pre' }, JSON.stringify(server.entry, null, 2)))
                : null)
            : h(React.Fragment, null,
              h('div', { className: 'dshmcp-toolbar' },
                h('div', { className: 'dshmcp-grow' }, h('p', { className: 'dshmcp-hint' }, t('servers.probeHint'))),
                h(Button, { size: 'sm', onClick: function () { setPanel(null) } }, h(IconX, { size: 13 }), t('servers.closePanel'))),
              probeState === null || probeState.loading === true
                ? h('p', { className: 'dshmcp-hint' }, t('servers.testing'))
                : h(ProbeResultView, { t: t, result: probeState.result }))))
    }

    function ServerForm(props) {
      const t = props.t
      const mode = props.mode
      const initial = entryToDraft(props.initialEntry)
      const [name, setName] = useState(props.initialName || '')
      const [transport, setTransport] = useState(initial.transport)
      const [command, setCommand] = useState(initial.command)
      const [argsText, setArgsText] = useState(initial.argsText)
      const [envText, setEnvText] = useState(initial.envText)
      const [cwd, setCwd] = useState(initial.cwd)
      const [url, setUrl] = useState(initial.url)
      const [headersText, setHeadersText] = useState(initial.headersText)
      const [enabled, setEnabled] = useState(initial.enabled)
      const [startupTimeoutMs, setStartupTimeoutMs] = useState(initial.startupTimeoutMs)
      const [toolCallTimeoutMs, setToolCallTimeoutMs] = useState(initial.toolCallTimeoutMs)
      const [closeTimeoutMs, setCloseTimeoutMs] = useState(initial.closeTimeoutMs)
      const [error, setError] = useState(null)
      const [saving, setSaving] = useState(false)

      function submit() {
        setError(null)
        if (mode === 'create') {
          if (!/^[A-Za-z0-9_-]{1,32}$/.test(name.trim())) { setError(t('form.invalidName')); return }
          if (props.existingNames && props.existingNames.indexOf(name.trim()) !== -1) { setError(t('form.nameTaken')); return }
        }
        let entry
        try {
          entry = buildEntry({
            transport: transport,
            command: command,
            argsText: argsText,
            envText: envText,
            cwd: cwd,
            url: url,
            headersText: headersText,
            enabled: enabled,
            startupTimeoutMs: startupTimeoutMs,
            toolCallTimeoutMs: toolCallTimeoutMs,
            closeTimeoutMs: closeTimeoutMs,
            extra: initial.extra,
          }, t)
        } catch (validationError) {
          setError(validationError.message)
          return
        }
        setSaving(true)
        Promise.resolve(props.onSave({ name: name.trim(), entry: entry })).catch(function (saveError) {
          setSaving(false)
          setError(saveError.message)
        })
      }

      return h(Modal, {
        title: mode === 'create' ? t('form.addTitle') : t('form.editTitle'),
        closeLabel: t('app.close'),
        dismissible: !saving,
        onClose: props.onClose,
        footer: h(React.Fragment, null,
          h(Button, { onClick: props.onClose, disabled: saving }, t('app.cancel')),
          h(Button, { variant: 'primary', disabled: saving, onClick: submit }, saving ? t('app.saving') : t('app.save'))),
      },
        error ? h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, error) : null,
        h(Field, { label: t('form.name'), hint: mode === 'create' ? t('form.nameHint') : undefined },
          h('input', {
            className: 'dshmcp-input',
            value: name,
            'aria-label': t('form.name'),
            disabled: mode !== 'create',
            autoFocus: mode === 'create',
            spellCheck: false,
            onChange: function (event) { setName(event.target.value) },
          })),
        h(Field, { label: t('form.transport') },
          h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
            h(Button, {
              variant: transport === 'stdio' ? 'primary' : undefined,
              size: 'sm',
              'aria-pressed': transport === 'stdio' ? 'true' : 'false',
              onClick: function () { setTransport('stdio') },
            }, t('form.transport.stdio')),
            h(Button, {
              variant: transport === 'streamable-http' ? 'primary' : undefined,
              size: 'sm',
              'aria-pressed': transport === 'streamable-http' ? 'true' : 'false',
              onClick: function () { setTransport('streamable-http') },
            }, t('form.transport.http')))),
        transport === 'stdio'
          ? h(React.Fragment, null,
            h(Field, { label: t('form.command') },
              h('input', {
                className: 'dshmcp-input', value: command, spellCheck: false,
                'aria-label': t('form.command'),
                placeholder: t('form.commandPlaceholder'),
                autoFocus: mode !== 'create',
                onChange: function (event) { setCommand(event.target.value) },
              })),
            h(Field, { label: t('form.args') },
              h('textarea', {
                className: 'dshmcp-textarea', value: argsText, spellCheck: false, style: { minHeight: '84px' },
                'aria-label': t('form.args'),
                onChange: function (event) { setArgsText(event.target.value) },
              })),
            h(Field, { label: t('form.env'), hint: t('form.envHint') },
              h('textarea', {
                className: 'dshmcp-textarea', value: envText, spellCheck: false, style: { minHeight: '64px' },
                'aria-label': t('form.env'),
                onChange: function (event) { setEnvText(event.target.value) },
              })),
            h(Field, { label: t('form.cwd') },
              h('input', {
                className: 'dshmcp-input', value: cwd, spellCheck: false,
                'aria-label': t('form.cwd'),
                onChange: function (event) { setCwd(event.target.value) },
              })))
          : h(React.Fragment, null,
            h(Field, { label: t('form.url') },
              h('input', {
                className: 'dshmcp-input', value: url, spellCheck: false,
                'aria-label': t('form.url'),
                placeholder: 'https://example.com/mcp',
                autoFocus: mode !== 'create',
                onChange: function (event) { setUrl(event.target.value) },
              })),
            h(Field, { label: t('form.headers') },
              h('textarea', {
                className: 'dshmcp-textarea', value: headersText, spellCheck: false, style: { minHeight: '64px' },
                'aria-label': t('form.headers'),
                onChange: function (event) { setHeadersText(event.target.value) },
              }))),
        h('label', { className: 'dshmcp-field', style: { flexDirection: 'row', alignItems: 'center', gap: '8px' } },
          h(Switch, { checked: enabled, label: t('form.enabled'), onChange: setEnabled }),
          h('span', { className: 'dshmcp-field-label' }, t('form.enabled'))),
        h('details', null,
          h('summary', { className: 'dshmcp-disclosure' }, t('form.advanced')),
          h('div', { className: 'dshmcp-grid', style: { marginTop: '10px' } },
            h(Field, { label: t('form.startupTimeout') },
              h('input', { className: 'dshmcp-input', value: startupTimeoutMs, inputMode: 'numeric', 'aria-label': t('form.startupTimeout'), onChange: function (event) { setStartupTimeoutMs(event.target.value) } })),
            h(Field, { label: t('form.toolTimeout') },
              h('input', { className: 'dshmcp-input', value: toolCallTimeoutMs, inputMode: 'numeric', 'aria-label': t('form.toolTimeout'), onChange: function (event) { setToolCallTimeoutMs(event.target.value) } })),
            h(Field, { label: t('form.closeTimeout') },
              h('input', { className: 'dshmcp-input', value: closeTimeoutMs, inputMode: 'numeric', 'aria-label': t('form.closeTimeout'), onChange: function (event) { setCloseTimeoutMs(event.target.value) } })))))
    }

    // ── plugins tab ─────────────────────────────────────────────────────────
    function localizedText(localize, value) {
      if (value === undefined || value === null) return ''
      if (typeof value === 'string') return value
      try {
        const resolved = localize(value)
        if (typeof resolved === 'string' && resolved !== '') return resolved
      } catch (error) {
        // fall through to the built-in picker
      }
      return pickLocalized(value, currentLanguage())
    }

    function phaseLabel(t, phase) {
      if (phase === 'pending') return t('plugins.phase.pending')
      if (phase === 'loading') return t('plugins.phase.loading')
      if (phase === 'active') return t('plugins.phase.active')
      if (phase === 'failed') return t('plugins.phase.failed')
      if (phase === 'unloading') return t('plugins.phase.unloading')
      return t('plugins.phase.none')
    }

    function phaseTone(phase) {
      if (phase === 'active') return 'ok'
      if (phase === 'failed') return 'error'
      if (phase === 'pending' || phase === 'loading' || phase === 'unloading') return 'warn'
      return 'idle'
    }

    function PluginRow(props) {
      const t = props.t
      const plugin = props.plugin
      const busy = props.busy
      const readOnly = typeof plugin.readOnlyReason === 'string'
      return h('div', { className: 'dshmcp-tool-row', style: { display: 'flex', alignItems: 'center', gap: '10px' } },
        h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
          h('div', { className: 'dshmcp-row-name', style: { fontSize: '13px', fontWeight: 500 } },
            h('span', null, localizedText(props.localize, plugin.meta && plugin.meta.title) || plugin.moduleName.split('/').pop()),
            h(Chip, { tone: phaseTone(plugin.fiberPhase) }, phaseLabel(t, plugin.fiberPhase)),
            !plugin.enabled ? h(Chip, null, t('app.disabled')) : null,
            readOnly ? h(Chip, null, t('plugins.readOnly', { reason: t('plugins.readOnly.' + plugin.readOnlyReason) })) : null),
          h('div', { className: 'dshmcp-target' }, plugin.moduleName + ' · ' + plugin.entryId),
          plugin.diagnostic ? h('div', { className: 'dshmcp-error-text', style: { marginTop: '2px' } }, plugin.diagnostic) : null),
        h(Switch, {
          checked: plugin.enabled === true,
          disabled: readOnly || busy !== null || plugin.patchId === undefined,
          label: (plugin.enabled === true ? t('plugins.disable') : t('plugins.enable')) + ' ' + plugin.moduleName,
          onChange: function (next) { props.onChange(plugin, next) },
        }))
    }

    function PluginsTab(props) {
      const t = props.t
      const data = props.data
      const [query, setQuery] = useState('')
      const busy = props.busy
      if (data === null) {
        if (props.error === null || props.error === undefined) return h(Spinner, { t: t('app.loading') })
        return h('div', { className: 'dshmcp-page' },
          h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, t('plugins.unavailable', { message: props.error })),
          h('div', { className: 'dshmcp-toolbar', style: { marginTop: '10px' } },
            h(Button, { onClick: props.onReload, disabled: props.loading === true }, h(IconRefresh, { size: 14 }), t('plugins.retry'))))
      }
      if (data.available === false) {
        return h('div', { className: 'dshmcp-page' },
          h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, t('plugins.unavailable', { message: data.error || props.error || '' })),
          h('div', { className: 'dshmcp-toolbar', style: { marginTop: '10px' } },
            h(Button, { onClick: props.onReload, disabled: props.loading === true }, h(IconRefresh, { size: 14 }), t('app.refresh'))))
      }
      const summary = data.summary || {}
      const bundles = Array.isArray(data.bundles) ? data.bundles : []
      const plugins = Array.isArray(data.plugins) ? data.plugins : []
      const pluginByEntry = new Map()
      for (const plugin of plugins) pluginByEntry.set(plugin.entryId, plugin)
      const usedEntryIds = new Set()
      for (const bundle of bundles) {
        for (const row of bundle.rows || []) {
          if (typeof row.entryId === 'string') usedEntryIds.add(row.entryId)
        }
      }
      const standalone = plugins.filter(function (plugin) { return !usedEntryIds.has(plugin.entryId) })
      const needle = query.trim().toLowerCase()
      function textOf(value) {
        return JSON.stringify(value === undefined ? '' : value).toLowerCase()
      }
      const visibleBundles = bundles.filter(function (bundle) {
        if (needle === '') return true
        return (bundle.name + ' ' + (bundle.description || '') + ' ' + textOf(bundle.meta)).toLowerCase().indexOf(needle) !== -1
      })
      const visibleStandalone = standalone.filter(function (plugin) {
        if (needle === '') return true
        return (plugin.moduleName + ' ' + textOf(plugin.meta)).toLowerCase().indexOf(needle) !== -1
      })
      function changeBundle(bundle, next) {
        props.onChange({ action: 'bundle', target: bundle.name, enabled: next })
      }
      function changePlugin(plugin, next) {
        if (typeof plugin.patchId !== 'string' || typeof plugin.entryId !== 'string') return
        // The plugin manager resolves toggled rows by Loader entry id, not the
        // profile patch id that marks a row as addressable.
        props.onChange({ action: 'plugin', target: plugin.entryId, enabled: next })
      }
      return h('div', { className: 'dshmcp-page' },
        h('div', { className: 'dshmcp-summary' },
          h(Chip, null, t('plugins.summary.plugins') + ': ' + String(summary.plugins || 0)),
          h(Chip, { tone: 'ok' }, t('plugins.summary.active') + ': ' + String(summary.active || 0)),
          h(Chip, { tone: (summary.failed || 0) > 0 ? 'error' : undefined }, t('plugins.summary.failed') + ': ' + String(summary.failed || 0)),
          h(Chip, null, t('plugins.summary.disabled') + ': ' + String(summary.disabled || 0)),
          h(Chip, null, t('plugins.summary.bundles') + ': ' + String(summary.bundlesEnabled || 0) + '/' + String(summary.bundles || 0))),
        h('div', { className: 'dshmcp-toolbar' },
          h('div', { className: 'dshmcp-grow' },
            h('input', {
              className: 'dshmcp-input', value: query, placeholder: t('plugins.search'),
              'aria-label': t('plugins.search'),
              onChange: function (event) { setQuery(event.target.value) },
            })),
          h(Button, { onClick: props.onReload, disabled: props.loading === true }, h(IconRefresh, { size: 14 }), t('app.refresh')),
          h(Button, { onClick: props.onOpenBuiltin }, h(IconExternal, { size: 14 }), t('plugins.openBuiltin'))),
        visibleBundles.length === 0 && visibleStandalone.length === 0
          ? h(EmptyState, null, needle === '' ? t('plugins.empty') : t('plugins.noMatch'))
          : null,
        visibleBundles.length === 0 ? null : h('div', { className: 'dshmcp-list' },
          visibleBundles.map(function (bundle) {
            const bundleBusy = busy === 'bundle:' + bundle.name
            return h('div', { key: bundle.name, className: 'dshmcp-card' },
              h('div', { className: 'dshmcp-card-head' },
                h('div', { className: 'dshmcp-row-main' },
                  h('div', { className: 'dshmcp-row-name' },
                    h('span', null, localizedText(props.localize, bundle.meta && bundle.meta.title) || bundle.name),
                    bundle.version ? h('span', { className: 'dshmcp-mono', style: { color: 'var(--dsw-alias-label-tertiary)' } }, 'v' + bundle.version) : null,
                    bundle.official ? h(Chip, null, t('plugins.bundle.official')) : null,
                    bundle.installed === false ? h(Chip, { tone: 'warn' }, t('plugins.bundle.missing')) : null,
                    h(Chip, null, t('plugins.rowCount', { count: (bundle.rows || []).length }))),
                  bundle.description || (bundle.meta && bundle.meta.description)
                    ? h('div', { className: 'dshmcp-detail' }, localizedText(props.localize, (bundle.meta && bundle.meta.description) || bundle.description))
                    : null,
                  bundle.error ? h('div', { className: 'dshmcp-error-text', style: { marginTop: '4px' } }, String(bundle.error.code) + (bundle.error.diagnostic ? ': ' + bundle.error.diagnostic : '')) : null),
                h(Switch, {
                  checked: bundle.enabled === true,
                  disabled: busy !== null || typeof bundle.readOnlyReason === 'string',
                  label: (bundle.enabled === true ? t('plugins.disable') : t('plugins.enable')) + ' ' + bundle.name,
                  onChange: function (next) { changeBundle(bundle, next) },
                }),
                bundleBusy ? h('span', { className: 'dshmcp-hint' }, '…') : null),
              (bundle.rows || []).length === 0 ? null : h('div', { className: 'dshmcp-card-body', style: { paddingTop: '4px', paddingBottom: '4px' } },
                bundle.rows.map(function (row, index) {
                  const plugin = typeof row.entryId === 'string' ? pluginByEntry.get(row.entryId) : undefined
                  if (plugin === undefined) {
                    return h('div', { key: row.rowId + ':' + String(index), className: 'dshmcp-tool-row' },
                      h('div', { className: 'dshmcp-tool-name' }, row.moduleName),
                      h('div', { className: 'dshmcp-hint' }, t('plugins.phase.none')))
                  }
                  return h(PluginRow, {
                    key: plugin.entryId, t: t, localize: props.localize, plugin: plugin, busy: busy,
                    onChange: changePlugin,
                  })
                })))
          })),
        visibleStandalone.length === 0 ? null : h('div', null,
          h('h3', { className: 'dshmcp-field-label', style: { margin: '0 0 8px' } }, t('plugins.rows')),
          h('div', { className: 'dshmcp-list' },
            visibleStandalone.map(function (plugin) {
              return h('div', { key: plugin.entryId, className: 'dshmcp-card', style: { padding: '2px 14px' } },
                h(PluginRow, {
                  t: t, localize: props.localize, plugin: plugin, busy: busy,
                  onChange: changePlugin,
                }))
            }))),
        h('div', { className: 'dshmcp-footer' }, t('plugins.subtitle')))
    }

    // ── market tab ──────────────────────────────────────────────────────────
    function marketName(item, localize) {
      return localizedText(localize, item.name) || item.nameText || item.id
    }

    function marketDescription(item, localize) {
      return localizedText(localize, item.description)
    }

    function suggestMarketServerName(item) {
      const raw = String(item.id || item.nameText || 'mcp-server').toLowerCase()
      const base = raw.replace(/^[^a-z0-9]+/, '').replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32)
      return /^[A-Za-z0-9_-]{1,32}$/.test(base) && base !== '' ? base : 'mcp-server'
    }

    const SAMPLE_LOCAL_INDEX = [
      '{',
      '  "servers": [',
      '    {',
      '      "id": "team-docs",',
      '      "name": { "zh": "团队文档 MCP", "en": "Team docs MCP" },',
      '      "description": { "zh": "内部文档检索服务", "en": "Internal docs search" },',
      '      "publisher": "Platform team",',
      '      "transport": "stdio",',
      '      "command": "npx",',
      '      "args": ["-y", "@team/docs-mcp"],',
      '      "env": [{ "name": "DOCS_TOKEN", "required": true, "secret": true }]',
      '    }',
      '  ]',
      '}',
    ].join('\n')

    function InstallDialog(props) {
      const t = props.t
      const localize = props.localize
      const detail = props.detail
      const item = detail.item
      const install = detail.install || {}
      const canInstall = install.supported === true || install.requiresDeploy === true
      const serverName = marketName(item, localize)
      const serverDescription = marketDescription(item, localize)
      const [name, setName] = useState(suggestMarketServerName(item))
      const [envValues, setEnvValues] = useState({})
      const [headerValues, setHeaderValues] = useState({})
      const [token, setToken] = useState(props.token || '')
      const [error, setError] = useState(null)
      const [confirmOverwrite, setConfirmOverwrite] = useState(false)
      const busy = props.busy === true
      const env = Array.isArray(item.env) ? item.env : []
      const headers = Array.isArray(item.headers) ? item.headers : []
      const existingNames = Array.isArray(props.existingNames) ? props.existingNames : []
      const hasSecretFields = env.some(field => field.secret === true) || headers.some(field => field.secret === true)

      function submit() {
        setError(null)
        if (!/^[A-Za-z0-9_-]{1,32}$/.test(name.trim())) { setError(t('form.invalidName')); return }
        if (install.requiresDeploy === true && token.trim() === '') { setError(t('market.deployNeedsToken')); return }
        const missing = []
        for (const field of env) {
          if (field.required === true && String(envValues[field.name] || '').trim() === '') missing.push(field.name)
        }
        for (const field of headers) {
          if (field.required === true && String(headerValues[field.name] || '').trim() === '') missing.push(field.name)
        }
        if (missing.length > 0) { setError(t('market.requiredMissing', { fields: missing.join(', ') })); return }
        if (existingNames.indexOf(name.trim()) !== -1 && !confirmOverwrite) {
          setConfirmOverwrite(true)
          setError(t('market.overwriteConfirm'))
          return
        }
        setConfirmOverwrite(false)
        props.onInstall({ source: item.source, id: item.id, name: name.trim(), env: envValues, headers: headerValues, token: token.trim() })
          .catch(function (installError) { setError(installError.message) })
      }

      const note = install.note ? localizedText(localize, install.note) : ''
      return h(Modal, {
        title: t('market.installTitle'),
        closeLabel: t('app.close'),
        dismissible: !busy,
        onClose: props.onClose,
        footer: h(React.Fragment, null,
          h(Button, { onClick: props.onClose, disabled: busy }, t('app.cancel')),
          h(Button, { variant: 'primary', disabled: busy || !canInstall, onClick: submit },
            busy ? t('market.installing') : confirmOverwrite ? t('market.overwrite') : t('market.install'))),
      },
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
          h('div', { className: 'dshmcp-row-name' },
            h('span', null, serverName),
            item.verified === true ? h(Chip, { tone: 'ok' }, t('market.verified')) : null,
            item.installable !== true && item.unsupportedSse === true ? h(Chip, { tone: 'warn' }, 'SSE') : null),
          serverDescription !== '' ? h('p', { className: 'dshmcp-hint' }, serverDescription) : null),
        error ? h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, error) : null,
        note !== '' ? h('p', { className: 'dshmcp-hint' }, note) : null,
        install.requiresDeploy === true ? h('p', { className: 'dshmcp-hint' }, t('market.deployConsent')) : null,
        h('div', { className: 'dshmcp-kv' },
          h('span', { className: 'dshmcp-kv-key' }, t('market.publisher')),
          h('span', { className: 'dshmcp-kv-value' }, item.publisher || '—'),
          h('span', { className: 'dshmcp-kv-key' }, t('market.transport')),
          h('span', { className: 'dshmcp-kv-value' }, item.transport || '—'),
          item.command ? h('span', { className: 'dshmcp-kv-key' }, t('market.installCommand')) : null,
          item.command ? h('span', { className: 'dshmcp-kv-value dshmcp-mono' }, [item.command].concat(item.args || []).join(' ')) : null,
          item.url ? h('span', { className: 'dshmcp-kv-key' }, t('market.installEndpoint')) : null,
          item.url ? h('span', { className: 'dshmcp-kv-value dshmcp-mono' }, item.url) : null,
          item.license ? h('span', { className: 'dshmcp-kv-key' }, t('market.license')) : null,
          item.license ? h('span', { className: 'dshmcp-kv-value' }, item.license) : null),
        item.homepage || item.repository
          ? h('div', { style: { display: 'flex', gap: '12px', flexWrap: 'wrap' } },
            safeLink(item.homepage) ? h('a', { href: safeLink(item.homepage), target: '_blank', rel: 'noreferrer noopener', className: 'dshmcp-hint' }, t('market.homepage')) : null,
            safeLink(item.repository) ? h('a', { href: safeLink(item.repository), target: '_blank', rel: 'noreferrer noopener', className: 'dshmcp-hint' }, t('market.repository')) : null)
          : null,
        install.supported !== true && install.requiresDeploy !== true && install.unsupportedSse !== true
          ? h('div', { className: 'dshmcp-banner' }, t('market.notInstallable'))
          : null,
        install.requiresDeploy === true
          ? h(Field, { label: t('market.token'), hint: t('market.tokenHint') },
            h('input', {
              className: 'dshmcp-input dshmcp-secret', type: 'password', value: token, spellCheck: false, autoComplete: 'off',
              'aria-label': t('market.token'),
              onChange: function (event) { setToken(event.target.value); props.onToken(event.target.value) },
            }))
          : null,
        hasSecretFields ? h('p', { className: 'dshmcp-hint' }, t('market.secretHint')) : null,
        h(Field, { label: t('market.serverName'), hint: t('form.nameHint') },
          h('input', {
            className: 'dshmcp-input', value: name, spellCheck: false,
            'aria-label': t('market.serverName'),
            onChange: function (event) { setName(event.target.value) },
          })),
        env.length === 0 ? null : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
          h('div', { className: 'dshmcp-field-label' }, t('market.envRequired')),
          env.map(function (variable) {
            return h(Field, {
              key: variable.name,
              label: variable.name + (variable.required === true ? ' *' : ''),
              hint: localizedText(localize, variable.description) || undefined,
            },
              h('input', {
                className: 'dshmcp-input',
                type: variable.secret === true ? 'password' : 'text',
                value: envValues[variable.name] || '',
                spellCheck: false,
                'aria-label': variable.name,
                onChange: function (event) {
                  const next = Object.assign({}, envValues)
                  next[variable.name] = event.target.value
                  setEnvValues(next)
                },
              }))
          })),
        headers.length === 0 ? null : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
          h('div', { className: 'dshmcp-field-label' }, t('market.headersRequired')),
          headers.map(function (header) {
            return h(Field, {
              key: header.name,
              label: header.name + (header.required === true ? ' *' : ''),
              hint: localizedText(localize, header.description) || undefined,
            },
              h('input', {
                className: 'dshmcp-input',
                type: header.secret === true ? 'password' : 'text',
                value: headerValues[header.name] || '',
                spellCheck: false,
                'aria-label': header.name,
                onChange: function (event) {
                  const next = Object.assign({}, headerValues)
                  next[header.name] = event.target.value
                  setHeaderValues(next)
                },
              }))
          })),
        h('p', { className: 'dshmcp-hint' }, t('market.trustNote')))
    }

    /** ModelScope's published browse window; both values stay in sync with the Host adapter. */
    const MARKET_PAGE_SIZE = 12
    const MARKET_MAX_PAGE = Math.floor(100 / MARKET_PAGE_SIZE)

    function MarketTab(props) {
      const t = props.t
      const localize = props.localize
      const [sources, setSources] = useState(null)
      const [sourcesError, setSourcesError] = useState(null)
      const [localInfo, setLocalInfo] = useState(null)
      const [source, setSource] = useState('modelscope')
      const [query, setQuery] = useState('')
      const [committed, setCommitted] = useState('')
      const [page, setPage] = useState(1)
      const [data, setData] = useState(null)
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState(null)
      const [detail, setDetail] = useState(null)
      const [detailLoading, setDetailLoading] = useState(false)
      const [installBusy, setInstallBusy] = useState(false)
      const [installRevision, setInstallRevision] = useState(undefined)
      const [token, setToken] = useState('')
      const seq = useRef(0)

      useEffect(function () {
        let cancelled = false
        apiRequest('/market/sources').then(function (payload) {
          if (cancelled) return
          setSources(payload.sources || [])
          setLocalInfo(payload.local || null)
        }).catch(function (loadError) {
          if (!cancelled) setSourcesError(loadError.message)
        })
        return function () { cancelled = true }
      }, [])

      useEffect(function () {
        const current = ++seq.current
        setLoading(true)
        setError(null)
        const params = '?source=' + encodeURIComponent(source) + '&q=' + encodeURIComponent(committed) + '&page=' + String(page) + '&pageSize=' + String(MARKET_PAGE_SIZE) + '&language=' + encodeURIComponent(currentLanguage())
        apiRequest('/market/search' + params).then(function (payload) {
          if (current !== seq.current) return
          setData(payload)
        }).catch(function (searchError) {
          if (current !== seq.current) return
          setError(searchError.message)
          setData(null)
        }).finally(function () {
          if (current === seq.current) setLoading(false)
        })
      }, [source, committed, page])

      function submitSearch(event) {
        if (event) event.preventDefault()
        setPage(1)
        setCommitted(query.trim())
      }

      function changeSource(next) {
        setSource(next)
        setPage(1)
        setData(null)
        setLoading(true)
        setError(null)
      }

      function openDetail(item) {
        setDetailLoading(true)
        setDetail(null)
        // Capture the configuration revision at open, so a concurrent edit is
        // refused instead of overwritten when the install finally saves.
        setInstallRevision(props.expectedRevision)
        apiRequest('/market/detail', {
          method: 'POST',
          body: { source: item.source, id: item.id, token: token.trim(), language: currentLanguage() },
        })
          .then(function (payload) { setDetail(payload) })
          .catch(function (detailError) { props.toast(detailError.message, 'error') })
          .finally(function () { setDetailLoading(false) })
      }

      function install(request) {
        setInstallBusy(true)
        return apiRequest('/market/install', {
          method: 'POST',
          timeoutMs: 180000,
          body: Object.assign({ token: token.trim(), expectedRevision: installRevision }, request),
        }).then(function (payload) {
          setInstallBusy(false)
          setDetail(null)
          props.toast(t('toast.marketInstalled', { name: payload.installed }))
          props.onInstalled(payload)
        }).catch(async function (installError) {
          setInstallBusy(false)
          if (installError && (installError.code === 'conflict' || installError.code === 'settings/conflict')) {
            try {
              const latest = await apiRequest('/state')
              setInstallRevision(latest && latest.namespace ? latest.namespace.revision : undefined)
              if (typeof props.onStateUpdate === 'function') props.onStateUpdate(latest)
            } catch (refreshError) {
              // the conflict notice below still explains what happened
            }
            throw new Error(t('toast.conflict'))
          }
          throw installError
        })
      }

      const sourceDef = (sources || []).find(function (candidate) { return candidate.id === source })
      const items = data && Array.isArray(data.items) ? data.items : []
      const tokenField = source === 'modelscope'
        ? h('details', { style: { marginTop: '2px' } },
          h('summary', { className: 'dshmcp-disclosure' }, t('market.token')),
          h('div', { style: { marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px' } },
            h('input', {
              className: 'dshmcp-input', type: 'password', value: token, spellCheck: false, autoComplete: 'off',
              placeholder: 'ms-…',
              'aria-label': t('market.token'),
              onChange: function (event) { setToken(event.target.value) },
            }),
            h('p', { className: 'dshmcp-hint' }, t('market.tokenHint'))))
        : null
      const pageLimited = source === 'modelscope' && page >= MARKET_MAX_PAGE
      return h('div', { className: 'dshmcp-page' },
        h('div', { className: 'dshmcp-toolbar' },
          h('div', { className: 'dshmcp-grow' },
            h('form', { onSubmit: submitSearch, style: { display: 'flex', gap: '8px' } },
              h('input', {
                className: 'dshmcp-input', value: query, placeholder: t('market.search'),
                'aria-label': t('market.search'),
                onChange: function (event) { setQuery(event.target.value) },
              }),
              h(Button, { onClick: submitSearch }, h(IconSearch, { size: 14 }), t('market.searchAction')))),
          h(Field, { label: t('market.source'), style: { flexDirection: 'row', alignItems: 'center', gap: '8px' } },
            h('select', {
              className: 'dshmcp-select', value: source, disabled: sources === null,
              'aria-label': t('market.source'),
              onChange: function (event) { changeSource(event.target.value) },
            }, sources === null ? h('option', { value: source }, '…') : null,
            (sources || []).map(function (candidate) {
              return h('option', { key: candidate.id, value: candidate.id }, localizedText(localize, candidate.name))
            })))),
        tokenField,
        sourcesError ? h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, sourcesError) : null,
        data && data.degraded === true
          ? h('div', { className: 'dshmcp-banner' }, t('market.degraded', { message: data.error ? data.error.message : '' }))
          : null,
        data && data.error && data.degraded !== true
          ? h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, data.error.message)
          : null,
        source === 'local'
          ? h('div', { className: 'dshmcp-card' },
            h('div', { className: 'dshmcp-card-head' },
              h('div', { className: 'dshmcp-row-main' },
                h('div', { className: 'dshmcp-row-name' }, t('market.localTitle')),
                localInfo && localInfo.exists === true
                  ? h('div', { className: 'dshmcp-detail' }, localInfo.path || '')
                  : h('div', { className: 'dshmcp-detail' }, t('market.localMissing', { path: localInfo && localInfo.path ? localInfo.path : '<DSH home>/dsh-mcp-store/market.json' })),
                h('p', { className: 'dshmcp-hint', style: { marginTop: '6px' } }, t('market.localHint', { path: localInfo && localInfo.path ? localInfo.path : '<DSH home>/dsh-mcp-store/market.json' })),
                h('pre', { className: 'dshmcp-pre', style: { marginTop: '6px' } }, SAMPLE_LOCAL_INDEX))))
          : null,
        loading === true ? h(Spinner, { t: t('market.loading') }) : null,
        !loading && error !== null
          ? h('div', null,
            h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, error),
            h('div', { className: 'dshmcp-toolbar', style: { marginTop: '8px' } },
              h(Button, { onClick: function () { setPage(1); setCommitted(query.trim()) } }, h(IconRefresh, { size: 14 }), t('market.retry'))))
          : null,
        !loading && error === null && data !== null && items.length === 0
          ? h(EmptyState, null, t('market.empty'))
          : null,
        items.length === 0 ? null : h('div', { className: 'dshmcp-list' },
          items.map(function (item) {
            return h('div', { key: item.source + ':' + item.id, className: 'dshmcp-card' },
              h('div', { className: 'dshmcp-market-card' },
                h('div', { className: 'dshmcp-market-main' },
                  h('div', { className: 'dshmcp-market-name' }, marketName(item, localize)),
                  h('div', { className: 'dshmcp-market-publisher' }, (item.publisher || '') + (item.transport ? ' · ' + item.transport : '')),
                  h('div', { className: 'dshmcp-market-desc' }, marketDescription(item, localize) || ''),
                  (item.tags || []).length === 0 ? null : h('div', { className: 'dshmcp-tags' },
                    item.tags.slice(0, 6).map(function (tag) { return h('span', { key: tag, className: 'dshmcp-tag' }, tag) }))),
                h('div', { className: 'dshmcp-actions' },
                  h(Button, { size: 'sm', onClick: function () { openDetail(item) } }, t('market.detail')),
                  item.installable === true || item.requiresDeploy === true
                    ? h(Button, { size: 'sm', variant: 'primary', onClick: function () { openDetail(item) } }, t('market.install'))
                    : null))
            )
          })),
        data && typeof data.total === 'number'
          ? h('div', { className: 'dshmcp-pager' },
            h('span', null, t('market.results', { count: data.total }) + ' · ' + t('market.page', { page: page })),
            h(Button, { size: 'sm', disabled: page <= 1, onClick: function () { setPage(Math.max(1, page - 1)) } }, t('market.prev')),
            h(Button, {
              size: 'sm',
              disabled: data.hasMore !== true || source === 'modelscope' && page >= MARKET_MAX_PAGE,
              title: source === 'modelscope' && page >= MARKET_MAX_PAGE ? t('market.browseLimit') : undefined,
              onClick: function () { setPage(page + 1) },
            }, t('market.next')))
          : null,
        source === 'modelscope' && data && typeof data.total === 'number' && data.total > 100
          ? h('p', { className: 'dshmcp-hint' }, t('market.browseLimit'))
          : null,
        h('div', { className: 'dshmcp-footer' },
          (sourceDef && localizedText(localize, sourceDef.description) ? localizedText(localize, sourceDef.description) + ' ' : '') + t('market.attribution')),
        detailLoading === true ? h(Spinner, { t: t('app.loading') }) : null,
        detail !== null && detailLoading === false
          ? h(InstallDialog, {
            t: t, localize: localize, detail: detail, busy: installBusy, token: token,
            existingNames: props.existingNames,
            onToken: setToken,
            onClose: function () { setDetail(null) },
            onInstall: install,
          })
          : null)
    }

    // ── configuration tab ───────────────────────────────────────────────────
    function ConfigTab(props) {
      const t = props.t
      const [config, setConfig] = useState(null)
      const [text, setText] = useState(persistent.configDraft === null ? '' : persistent.configDraft)
      const [original, setOriginal] = useState('')
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const [notes, setNotes] = useState([])
      const [message, setMessage] = useState(null)
      const [confirmReload, setConfirmReload] = useState(false)

      useEffect(function () {
        if (confirmReload !== true) return undefined
        const timer = setTimeout(function () { setConfirmReload(false) }, 4000)
        return function () { clearTimeout(timer) }
      }, [confirmReload])

      function load() {
        setLoading(true)
        setError(null)
        setMessage(null)
        setConfirmReload(false)
        apiRequest('/config').then(function (payload) {
          setConfig(payload)
          const draft = persistent.configDraft
          const nextText = typeof draft === 'string' ? draft : payload.yaml
          setText(nextText)
          setOriginal(payload.yaml)
          if (typeof draft === 'string' && draft === payload.yaml) persistent.configDraft = null
        }).catch(function (loadError) {
          setError(loadError.message)
        }).finally(function () {
          setLoading(false)
        })
      }

      useEffect(load, [])

      function changeText(value) {
        setText(value)
        persistent.configDraft = value === original ? null : value
      }

      function apply() {
        setBusy(true)
        setError(null)
        setMessage(null)
        setNotes([])
        const revision = config && config.namespace ? config.namespace.revision : undefined
        apiRequest('/config', { method: 'POST', body: { yaml: text, expectedRevision: revision } })
          .then(function (payload) {
            setConfig(Object.assign({}, payload.configuration, { yaml: payload.yaml }))
            setText(payload.yaml)
            setOriginal(payload.yaml)
            persistent.configDraft = null
            setNotes(Array.isArray(payload.notes) ? payload.notes : [])
            setMessage(payload.changed === true ? t('config.applied') : t('config.unchanged'))
            if (props.onChanged) props.onChanged(payload.state)
            props.toast(payload.changed === true ? t('config.applied') : t('config.unchanged'))
          })
          .catch(function (saveError) {
            const conflict = saveError && (saveError.code === 'conflict' || saveError.code === 'settings/conflict')
            setError(conflict ? t('config.conflict') : t('config.parseError', { message: saveError.message }))
          })
          .finally(function () {
            setBusy(false)
          })
      }

      function copyPath() {
        const path = config && config.namespace ? config.namespace.configPath : null
        if (path === null || path === undefined) return
        try {
          navigator.clipboard.writeText(path).then(function () { props.toast(t('toast.copied')) }, function (copyError) {
            props.toast(t('toast.actionFailed', { message: copyError && copyError.message ? copyError.message : 'clipboard unavailable' }), 'error')
          })
        } catch (copyError) {
          props.toast(t('toast.actionFailed', { message: copyError && copyError.message ? copyError.message : 'clipboard unavailable' }), 'error')
        }
      }

      if (loading === true) return h(Spinner, { t: t('config.loading') })
      if (error !== null && config === null) {
        return h('div', { className: 'dshmcp-page' },
          h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, t('config.unavailable', { message: error })),
          h('div', { className: 'dshmcp-toolbar' },
            h(Button, { onClick: load }, h(IconRefresh, { size: 14 }), t('config.load'))))
      }
      const servers = config && config.servers ? config.servers : {}
      const serverCount = Object.keys(servers).length
      const dirty = text !== original
      const reload = function () {
        if (dirty && !confirmReload) { setConfirmReload(true); return }
        load()
      }
      const actions = h('div', { className: 'dshmcp-toolbar', style: { justifyContent: 'flex-end' } },
        h(Button, {
          onClick: function () { changeText(original); setError(null); setConfirmReload(false) },
          disabled: busy || !dirty,
        }, t('app.cancel')),
        h(Button, { variant: 'primary', onClick: apply, disabled: busy }, busy ? t('config.applying') : t('config.apply')))
      const body = h('div', { className: 'dshmcp-card-body' },
        h('div', { className: 'dshmcp-kv' },
          h('span', { className: 'dshmcp-kv-key' }, t('config.namespace')),
          h('span', { className: 'dshmcp-kv-value dshmcp-mono' }, config && config.namespace ? config.namespace.id : '—'),
          h('span', { className: 'dshmcp-kv-key' }, t('config.revision')),
          h('span', { className: 'dshmcp-kv-value' }, config && config.namespace ? String(config.namespace.revision) : '—'),
          h('span', { className: 'dshmcp-kv-key' }, t('config.serverCount')),
          h('span', { className: 'dshmcp-kv-value' }, t('config.servers', { count: serverCount })),
          h('span', { className: 'dshmcp-kv-key' }, t('config.path')),
          h('span', { className: 'dshmcp-kv-value dshmcp-mono' },
            config && config.namespace && config.namespace.configPath ? config.namespace.configPath : '—',
            config && config.namespace && config.namespace.configPath
              ? h(Button, { size: 'sm', style: { marginLeft: '8px' }, onClick: copyPath }, h(IconCopy, { size: 12 }), t('app.copy'))
              : null)),
        h('p', { className: 'dshmcp-hint' }, t('config.hint')),
        h('textarea', {
          className: 'dshmcp-textarea', value: text, spellCheck: false, style: { minHeight: '320px' },
          'aria-label': t('config.title'),
          onChange: function (event) { changeText(event.target.value) },
        }),
        error !== null ? h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, error) : null,
        confirmReload ? h('div', { className: 'dshmcp-banner' }, t('config.dirtyReload')) : null,
        message !== null ? h('div', { className: 'dshmcp-banner' }, message) : null,
        notes.length === 0 ? null : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
          h('div', { className: 'dshmcp-field-label' }, t('config.notes')),
          notes.map(function (note, index) { return h('p', { key: String(index), className: 'dshmcp-hint' }, note) })),
        actions)
      const head = h('div', { className: 'dshmcp-card-head' },
        h('div', { className: 'dshmcp-row-main' },
          h('div', { className: 'dshmcp-row-name' },
            h('span', null, t('config.title')),
            dirty ? h(Chip, { tone: 'warn' }, t('config.dirty')) : null),
          h('div', { className: 'dshmcp-detail' }, t('config.subtitle'))),
        h('div', { className: 'dshmcp-actions' },
          h(Button, { size: 'sm', onClick: reload, disabled: busy }, h(IconRefresh, { size: 13 }), confirmReload ? t('config.reloadConfirm') : t('config.load'))))
      return h('div', { className: 'dshmcp-page' }, h('div', { className: 'dshmcp-card' }, head, body))
    }

    // ── application ─────────────────────────────────────────────────────────
    function App(props) {
      const t = props.t
      const localize = props.localize
      const [tab, setTab] = useState(persistent.tab)
      const [state, setState] = useState(null)
      const [stateError, setStateError] = useState(null)
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(null)
      const busyKeys = useRef(new Set())
      const [toasts, setToasts] = useState([])
      const [editor, setEditor] = useState(null)
      const [plugins, setPlugins] = useState(null)
      const [pluginsLoading, setPluginsLoading] = useState(false)
      const [pluginsError, setPluginsError] = useState(null)
      const [query, setQuery] = useState('')
      const [showDisabled, setShowDisabled] = useState(true)
      const refreshSeq = useRef(0)
      const pluginsSeq = useRef(0)
      const pluginsPrefetched = useRef(false)
      const toastSeq = useRef(0)

      useEffect(function () { persistent.tab = tab }, [tab])

      const toast = useCallback(function (message, tone) {
        const id = ++toastSeq.current
        setToasts(function (list) { return list.concat([{ id: id, message: message, tone: tone }]) })
        setTimeout(function () {
          setToasts(function (list) { return list.filter(function (item) { return item.id !== id }) })
        }, TOAST_MS)
      }, [])

      const refresh = useCallback(function (options) {
        const quiet = options && options.quiet === true
        const current = ++refreshSeq.current
        if (!quiet) setLoading(true)
        return apiRequest('/state').then(function (payload) {
          if (current === refreshSeq.current) {
            setState(payload)
            setStateError(null)
          }
          return true
        }).catch(function (error) {
          if (current === refreshSeq.current) setStateError(error.message)
          return false
        }).finally(function () {
          if (current === refreshSeq.current && !quiet) setLoading(false)
        })
      }, [])

      useEffect(function () {
        refresh()
        const timer = setInterval(function () {
          if (typeof document === 'undefined' || document.hidden !== true) refresh({ quiet: true })
        }, POLL_MS)
        function onVisibility() {
          if (typeof document !== 'undefined' && document.hidden !== true) refresh({ quiet: true })
        }
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
        return function () {
          clearInterval(timer)
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [refresh])

      const loadPlugins = useCallback(function () {
        const current = ++pluginsSeq.current
        setPluginsLoading(true)
        setPluginsError(null)
        return apiRequest('/plugins').then(function (payload) {
          if (current !== pluginsSeq.current) return
          setPlugins(payload)
        }).catch(function (error) {
          if (current === pluginsSeq.current) setPluginsError(error.message)
        }).finally(function () {
          if (current === pluginsSeq.current) setPluginsLoading(false)
        })
      }, [])

      // Prefetch the inventory once so the tab badge is accurate without
      // visiting Plugins; a failure stays reported and is never retried in a
      // loop (only an explicit Reload or the tab effect retries).
      useEffect(function () {
        if (pluginsPrefetched.current || plugins !== null) return
        pluginsPrefetched.current = true
        loadPlugins()
      }, [plugins, loadPlugins])

      useEffect(function () {
        if (tab === 'plugins' && plugins === null && pluginsError === null && pluginsLoading !== true) loadPlugins()
      }, [tab, plugins, pluginsError, pluginsLoading, loadPlugins])

      function revision() {
        return state && state.namespace ? state.namespace.revision : undefined
      }

      function describeFailure(error) {
        return error && typeof error.message === 'string' ? error.message : String(error)
      }

      function begin(key) {
        busyKeys.current.add(key)
        setBusy(key)
      }

      function end(key) {
        busyKeys.current.delete(key)
        const remaining = Array.from(busyKeys.current)
        setBusy(remaining.length === 0 ? null : remaining[remaining.length - 1])
      }

      function run(key, action) {
        begin(key)
        return Promise.resolve().then(action).finally(function () { end(key) })
      }

      function busyFor(name) {
        if (busyKeys.current.has('probe:' + name)) return 'probe'
        if (busyKeys.current.has('server:' + name)) return 'server'
        return null
      }

      function handleMutationError(error) {
        if (error && (error.code === 'conflict' || error.code === 'settings/conflict')) {
          toast(t('toast.conflict'), 'error')
          refresh({ quiet: true })
          return
        }
        toast(t('toast.actionFailed', { message: describeFailure(error) }), 'error')
      }

      function toggleServer(server, enabled) {
        run('server:' + server.name, function () {
          return apiRequest('/servers', {
            method: 'POST',
            body: { action: 'enabled', name: server.name, enabled: enabled, expectedRevision: revision() },
          }).then(function (payload) {
            setState(payload.state)
            toast(t('toast.saved'))
          }).catch(handleMutationError)
        })
      }

      function restartServer(server) {
        run('server:' + server.name, function () {
          return apiRequest('/servers/restart', { method: 'POST', body: { name: server.name } })
            .then(function (payload) {
              setState(payload.state)
              toast(t('toast.restarted', { name: server.name }))
            }).catch(handleMutationError)
        })
      }

      function probeServer(name) {
        begin('probe:' + name)
        return apiRequest('/servers/probe', { method: 'POST', body: { name: name } })
          .then(function (payload) {
            refresh({ quiet: true })
            return payload.result
          })
          .finally(function () { end('probe:' + name) })
      }

      function loadTools(name) {
        return apiRequest('/tools?name=' + encodeURIComponent(name))
      }

      function deleteServer(server) {
        run('server:' + server.name, function () {
          return apiRequest('/servers', {
            method: 'POST',
            body: { action: 'delete', name: server.name, expectedRevision: revision() },
          }).then(function (payload) {
            setState(payload.state)
            const notes = Array.isArray(payload.notes) ? payload.notes : []
            if (notes.length > 0) toast(notes.join(' '))
            else toast(t('toast.deleted', { name: server.name }))
          }).catch(handleMutationError)
        })
      }

      async function saveEditor(request) {
        const target = editor !== null ? editor : { mode: 'create', server: null, revision: undefined }
        try {
          const payload = await apiRequest('/servers', {
            method: 'POST',
            body: {
              action: target.mode === 'edit' ? 'update' : 'create',
              name: request.name,
              entry: request.entry,
              // The revision captured when the dialog opened, so a concurrent
              // edit is refused instead of silently overwritten.
              expectedRevision: target.revision,
            },
          })
          setState(payload.state)
          setEditor(null)
          toast(t('toast.saved'))
        } catch (error) {
          if (error && (error.code === 'conflict' || error.code === 'settings/conflict')) {
            // Refresh the captured revision so a retry from the same dialog can
            // succeed after the user reviews the reloaded state.
            try {
              const latest = await apiRequest('/state')
              setState(latest)
              const nextRevision = latest && latest.namespace ? latest.namespace.revision : undefined
              setEditor(function (current) {
                return current === null ? current : Object.assign({}, current, { revision: nextRevision })
              })
            } catch (refreshError) {
              // keep the dialog as-is; the message below still explains the conflict
            }
            throw new Error(t('toast.conflict'))
          }
          throw new Error(describeFailure(error))
        }
      }

      function changePlugin(request) {
        const key = (request.action === 'bundle' ? 'bundle:' : 'plugin:') + request.target
        begin(key)
        apiRequest('/plugins', { method: 'POST', body: request }).then(function (payload) {
          setPlugins(payload.inventory)
          const application = payload.result ? payload.result.application : undefined
          if (application === 'failed') toast(t('plugins.change.failed'), 'error')
          else if (application === 'restart-required') toast(t('plugins.change.restart'))
          else if (application === 'overridden') toast(t('plugins.change.overridden'))
          else toast(t('toast.pluginChanged'))
        }).catch(function (error) {
          toast(t('toast.actionFailed', { message: describeFailure(error) }), 'error')
        }).finally(function () {
          end(key)
        })
      }

      function openDocs() {
        let opened = false
        try {
          if (typeof props.onOpenDocs === 'function') opened = props.onOpenDocs() === true
        } catch (error) {
          opened = false
        }
        if (opened) return
        try {
          window.open(DOCS_URL, '_blank', 'noopener,noreferrer')
        } catch (error) {
          // window unavailable
        }
      }

      const capabilities = state && state.capabilities ? state.capabilities : null
      const managerAvailable = capabilities !== null && capabilities.mcpManager === true
      const namespaceAvailable = state !== null && state.namespace !== null && state.namespace !== undefined
      const actionsDisabled = state !== null && (managerAvailable !== true || namespaceAvailable !== true)
      const summary = state && state.summary ? state.summary : { total: 0, connected: 0, connecting: 0, failed: 0, disabled: 0, other: 0 }
      const servers = state && Array.isArray(state.servers) ? state.servers : []
      const needle = query.trim().toLowerCase()
      const visibleServers = servers.filter(function (server) {
        if (showDisabled !== true && server.statusKey === 'disabled') return false
        if (needle === '') return true
        const haystack = [server.name, server.display ? server.display.target : '', server.statusKey, server.source].join(' ').toLowerCase()
        return haystack.indexOf(needle) !== -1
      })
      const pluginCount = plugins && plugins.summary ? plugins.summary.plugins : 0
      const tabDefs = [
        { id: 'servers', label: t('tab.servers'), icon: IconServer, count: servers.length },
        { id: 'plugins', label: t('tab.plugins'), icon: IconBox, count: pluginCount },
        { id: 'market', label: t('tab.market'), icon: IconStore },
        { id: 'config', label: t('tab.config'), icon: IconFile },
      ]
      const activeTab = tabDefs.find(function (definition) { return definition.id === tab }) || tabDefs[0]

      function onTabsKeyDown(event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        const index = tabDefs.findIndex(function (definition) { return definition.id === tab })
        const delta = event.key === 'ArrowRight' ? 1 : -1
        const nextIndex = (index + delta + tabDefs.length) % tabDefs.length
        event.preventDefault()
        setTab(tabDefs[nextIndex].id)
        const nodes = event.currentTarget.querySelectorAll('[role="tab"]')
        if (nodes[nextIndex] && typeof nodes[nextIndex].focus === 'function') nodes[nextIndex].focus()
      }

      const showServerError = stateError !== null || (state !== null && state.error && state.error.message)
      const hiddenByFilter = servers.length > 0 && visibleServers.length === 0
      const noServers = !loading && !showServerError && visibleServers.length === 0

      let content = null
      if (tab === 'servers') {
        content = h('div', { className: 'dshmcp-page' },
          h('div', { className: 'dshmcp-toolbar' },
            h('div', { className: 'dshmcp-grow', style: { position: 'relative' } },
              h('input', {
                className: 'dshmcp-input', value: query, placeholder: t('servers.search'),
                'aria-label': t('servers.search'),
                onChange: function (event) { setQuery(event.target.value) },
              })),
            h(Button, {
              size: 'sm',
              variant: showDisabled === true ? 'primary' : undefined,
              'aria-pressed': showDisabled === true ? 'true' : 'false',
              onClick: function () { setShowDisabled(!showDisabled) },
            }, t('servers.showDisabled')),
            h(Button, { size: 'sm', onClick: function () { setTab('config') }, title: t('servers.openConfig') }, h(IconFile, { size: 13 }), t('servers.openConfig')),
            h(Button, {
              size: 'sm', variant: 'primary',
              disabled: actionsDisabled,
              onClick: function () { setEditor({ mode: 'create', server: null, revision: revision() }) },
            }, h(IconPlus, { size: 14 }), t('servers.add'))),
          stateError !== null ? h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, t('toast.stateError', { message: stateError })) : null,
          managerAvailable !== true && state !== null ? h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, t('servers.managerUnavailable')) : null,
          state !== null && state.error ? h('div', { className: 'dshmcp-banner', 'data-tone': 'error' }, state.error.message) : null,
          loading === true && state === null ? h(Spinner, { t: t('app.loading') }) : null,
          noServers
            ? h('div', null,
              h(EmptyState, null, needle !== '' ? t('servers.noMatch') : hiddenByFilter ? t('servers.hiddenByFilter') : t('servers.empty')),
              needle !== '' || !showDisabled
                ? h('div', { className: 'dshmcp-toolbar', style: { justifyContent: 'center', marginTop: '8px' } },
                  needle !== '' ? h(Button, { onClick: function () { setQuery('') } }, t('servers.filterClear')) : null,
                  !showDisabled ? h(Button, { onClick: function () { setShowDisabled(true) } }, t('servers.showDisabled')) : null)
                : null)
            : h('div', { className: 'dshmcp-list' },
              visibleServers.map(function (server) {
                return h(ServerCard, {
                  key: server.name,
                  t: t,
                  server: server,
                  busy: busyFor(server.name),
                  actionsDisabled: actionsDisabled,
                  onLoadTools: loadTools,
                  onToggle: toggleServer,
                  onRestart: restartServer,
                  onProbe: probeServer,
                  onEdit: function (target) { setEditor({ mode: 'edit', server: target, revision: revision() }) },
                  onDelete: deleteServer,
                })
              })))
      } else if (tab === 'plugins') {
        content = h(PluginsTab, {
          t: t,
          localize: localize,
          data: plugins,
          loading: pluginsLoading,
          error: pluginsError,
          busy: busy,
          onReload: loadPlugins,
          onChange: changePlugin,
          onOpenBuiltin: props.onOpenBuiltin,
        })
      } else if (tab === 'market') {
        content = h(MarketTab, {
          t: t,
          localize: localize,
          toast: toast,
          expectedRevision: revision(),
          existingNames: servers.map(function (server) { return server.name }),
          onStateUpdate: function (latest) { if (latest && Array.isArray(latest.servers)) setState(latest) },
          onInstalled: function (payload) {
            if (payload && payload.state) setState(payload.state)
            setTab('servers')
          },
        })
      } else {
        content = h(ConfigTab, {
          t: t,
          toast: toast,
          onChanged: function (nextState) { if (nextState) setState(nextState) },
        })
      }

      return h('div', { className: 'dshmcp-root' },
        h('style', null, CSS),
        h('div', { className: 'dshmcp-page' },
          h('header', { className: 'dshmcp-header' },
            h('div', { className: 'dshmcp-brand' },
              h('div', { className: 'dshmcp-logo' }, h(IconPlug, { size: 22 })),
              h('div', { style: { minWidth: 0 } },
                h('h1', { className: 'dshmcp-title' }, t('app.title')),
                h('p', { className: 'dshmcp-subtitle' },
                  t('app.subtitle')
                  + (state && state.host && state.host.version ? ' · ' + t('app.pluginVersion', { version: state.host.version }) : '')
                  + (state && state.host && state.host.profile ? ' · ' + state.host.profile : '')))),
            h('div', { className: 'dshmcp-header-actions' },
              h(IconButton, { title: t('app.docs') + ' — ' + t('app.docsHint'), onClick: openDocs }, h(IconBook)),
              h(IconButton, {
                title: t('app.refresh'),
                busy: loading === true,
                onClick: function () {
                  refresh().then(function (ok) { if (ok) toast(t('toast.refreshed')) })
                },
              }, h(IconRefresh)))),
          state === null ? null : h('div', { className: 'dshmcp-summary' },
            h(Chip, { tone: (summary.connected || 0) > 0 ? 'ok' : undefined }, t('summary.connected', { count: summary.connected || 0 })),
            (summary.connecting || 0) > 0 ? h(Chip, { tone: 'warn' }, t('summary.connecting', { count: summary.connecting })) : null,
            (summary.failed || 0) > 0 ? h(Chip, { tone: 'error' }, t('summary.failed', { count: summary.failed })) : null,
            (summary.disabled || 0) > 0 ? h(Chip, null, t('summary.disabled', { count: summary.disabled })) : null,
            (summary.other || 0) > 0 ? h(Chip, { tone: 'warn' }, t('summary.other', { count: summary.other })) : null,
            h(Chip, null, t('summary.total', { count: summary.total || 0 }))),
          h('div', {
            className: 'dshmcp-tabs',
            role: 'tablist',
            'aria-label': t('app.title'),
            onKeyDown: onTabsKeyDown,
          },
            tabDefs.map(function (definition) {
              return h('button', {
                key: definition.id,
                type: 'button',
                role: 'tab',
                'aria-selected': tab === definition.id ? 'true' : 'false',
                tabIndex: tab === definition.id ? 0 : -1,
                className: 'dshmcp-tab',
                'data-active': tab === definition.id ? 'true' : 'false',
                onClick: function () { setTab(definition.id) },
              },
                h(definition.icon, { size: 14 }),
                definition.label,
                typeof definition.count === 'number' && definition.count > 0
                  ? h('span', { className: 'dshmcp-tab-count' }, String(definition.count))
                  : null)
            })),
          h('div', { role: 'tabpanel', 'aria-label': activeTab.label, tabIndex: -1 }, content)),
        editor !== null
          ? h(ServerForm, {
            t: t,
            mode: editor.mode,
            initialName: editor.server ? editor.server.name : '',
            initialEntry: editor.server ? editor.server.entry : null,
            existingNames: servers.map(function (server) { return server.name }),
            onSave: saveEditor,
            onClose: function () { setEditor(null) },
          })
          : null,
        h(Toasts, { items: toasts }))
    }

    // ── registration ────────────────────────────────────────────────────────
    return {
      inject: ['slots', 'locale'],
      __test: {
        ZH: ZH,
        EN: EN,
        NS: NS,
        PANEL_ID: PANEL_ID,
        DOCS_URL: DOCS_URL,
        App: App,
        SidebarIcon: SidebarIcon,
        ServerCard: ServerCard,
        ServerForm: ServerForm,
        PluginsTab: PluginsTab,
        MarketTab: MarketTab,
        ConfigTab: ConfigTab,
        ProbeResultView: ProbeResultView,
        InstallDialog: InstallDialog,
        translate: translate,
        pickLocalized: pickLocalized,
        entryToDraft: entryToDraft,
        buildEntry: buildEntry,
        parseKeyValueLines: parseKeyValueLines,
        statusLabel: statusLabel,
        statusTone: statusTone,
        marketName: marketName,
        suggestMarketServerName: suggestMarketServerName,
        safeLink: safeLink,
      },
      apply: function apply(ctx) {
        ctx.effect(function () {
          return ctx.locale.register(NS, { zh: ZH, en: EN })
        }, 'dsh-mcp-store: dictionaries')
        const t = typeof ctx.locale.bind === 'function'
          ? ctx.locale.bind(NS)
          : function (key, params) { return translate(ZH, key, params) }
        const localize = typeof ctx.locale.resolveText === 'function'
          ? function (value) {
            try {
              return ctx.locale.resolveText(value)
            } catch (error) {
              return pickLocalized(value, currentLanguage())
            }
          }
          : function (value) { return pickLocalized(value, currentLanguage()) }
        function openBuiltin() {
          try {
            const layout = typeof ctx.get === 'function' ? ctx.get('layout') : ctx.layout
            if (layout !== undefined && layout !== null && typeof layout.selectPanel === 'function') layout.selectPanel('plugins')
          } catch (error) {
            // layout navigation is optional
          }
        }
        function openDocs() {
          try {
            const navigation = typeof ctx.get === 'function' ? ctx.get('pluginNavigation') : undefined
            if (navigation !== undefined && navigation !== null && typeof navigation.openBundle === 'function') {
              navigation.openBundle('dsh-mcp-store')
              return true
            }
          } catch (error) {
            // fall back to the public documentation URL
          }
          return false
        }
        ctx.slots.inject('main', function () {
          return ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS }, function McpStorePanel() {
            return h(App, { t: t, localize: localize, onOpenBuiltin: openBuiltin, onOpenDocs: openDocs })
          })
        })
        ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 2,
            locale: NS,
            label: function () { return t('panel.label') },
          }, SidebarIcon)
        })
      },
    }
  },
})
