/**
 * dsh-mcp-manager — Host half.
 *
 * Serves the JSON API behind the sidebar console: a unified view of the
 * shipped MCP server fleet (`ctx.mcpManager`), the profile's plugin inventory
 * (`ctx.pluginManager`), MCP tools currently registered on `ctx.tools`, and
 * the Chinese open-source MCP market adapters. Configuration edits go through
 * `ctx.settings`, the same Host settings service the built-in configuration
 * surfaces use. The browser half lives in client.js and is loaded by the
 * `dsh.client` declaration in package.json.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHandlers, registerRoutes } from './lib/routes.js'

export const name = 'dsh-mcp-manager'

/**
 * Required Host services: `connection` registers the browser-facing JSON
 * routes and `tools` supplies the live MCP tool schemas. Every other service
 * this plugin reads (mcpManager, settings, configEditor, pluginManager,
 * profileContext) is optional so the console can explain what is missing
 * instead of failing activation.
 */
export const inject = ['connection', 'tools']

/** Read the plugin version without a JSON import attribute edge. */
function readVersion() {
  try {
    const manifest = fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')
    const parsed = JSON.parse(manifest)
    return typeof parsed.version === 'string' ? parsed.version : '0.0.0'
  } catch {
    return '0.0.0'
  }
}

/** Resolve the private data directory used for the local market index. */
function resolveDataDirectory(ctx) {
  try {
    const homePath = ctx.get('dshHomePath')
    if (typeof homePath === 'function') return homePath('dsh-mcp-manager')
  } catch {
    // fall through to the environment
  }
  const home = process.env.DSH_HOME?.trim() || path.join(os.homedir(), '.dsh')
  return path.join(home, 'dsh-mcp-manager')
}

/** Bind a logger level, tolerating a missing logger. */
function makeLogger(ctx) {
  const bind = level => {
    const logger = ctx.logger
    return typeof logger?.[level] === 'function' ? logger[level].bind(logger) : () => {}
  }
  return { info: bind('info'), warn: bind('warn'), error: bind('error'), debug: bind('debug') }
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx Host plugin context.
 */
export function apply(ctx) {
  const logger = makeLogger(ctx)
  const version = readVersion()
  const dataDirectory = resolveDataDirectory(ctx)
  try {
    fs.mkdirSync(dataDirectory, { recursive: true })
  } catch (error) {
    logger.warn(`[dsh-mcp-manager] cannot create data directory ${dataDirectory}: ${error instanceof Error ? error.message : String(error)}`)
  }
  const handlers = createHandlers({ ctx, dataDirectory, logger, version })
  registerRoutes(ctx, handlers, logger)
  logger.info(`[dsh-mcp-manager] host ready (v${version}, data: ${dataDirectory})`)
}
