/**
 * Read the MCP tools currently registered on the Host tool registry.
 *
 * `dsh-mcp-client` names every bridged tool `mcp__<serverName>__<rawName>`, so
 * the live registry is the authoritative list of what a server provides right
 * now. DSH 0.3 and later expose it as `ctx.tools.getAll()`, whose ToolDefinition
 * entries carry the same name, description, and parameters fields the panel
 * renders. Older Host builds expose those fields through `ctx.tools.schemas()`;
 * both shapes are read so the console keeps working across that API change.
 * Nothing is cached here.
 */

/** Every MCP tool's public name starts with this prefix. */
const MCP_TOOL_PREFIX = 'mcp__'

/**
 * Whether the Host exposes a readable live tool registry.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context providing `tools`.
 * @returns {boolean} true when `getAll()` (DSH 0.3) or `schemas()` (older) is callable.
 */
export function hasToolRegistry(ctx) {
  try {
    const registry = ctx.tools
    return registry !== undefined
      && (typeof registry.getAll === 'function' || typeof registry.schemas === 'function')
  } catch {
    return false
  }
}

/**
 * Read the tool entries the Host registry currently exposes.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context providing `tools`.
 * @returns {{ entries: readonly object[] } | { error: string }} live entries or a diagnostic.
 */
function readRegistryEntries(ctx) {
  let registry
  try {
    registry = ctx.tools
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
  if (registry === undefined) return { error: 'the Host tool registry is unavailable' }
  const read = typeof registry.getAll === 'function'
    ? () => registry.getAll()
    : typeof registry.schemas === 'function'
      ? () => registry.schemas()
      : undefined
  if (read === undefined) return { error: 'the Host tool registry is unavailable' }
  try {
    const entries = read()
    return Array.isArray(entries) ? { entries } : { error: 'the Host tool registry returned no schema list' }
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * Read live tool schemas, filtered to the given MCP server names.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context providing `tools`.
 * @param {Iterable<string>} serverNames managed server names.
 * @returns {{ tools: Map<string, Array<{ name: string, rawName: string, description: string, parameters: unknown }>>, error?: string }} tools by server.
 */
export function collectMcpTools(ctx, serverNames) {
  const byServer = new Map()
  const names = [...new Set(serverNames)].filter(name => typeof name === 'string' && name !== '')
  for (const name of names) byServer.set(name, [])
  const read = readRegistryEntries(ctx)
  if (read.error !== undefined) return { tools: byServer, error: read.error }
  // Longest name first so `a_b` wins over `a` for `mcp__a_b__tool`.
  const ordered = [...names].sort((left, right) => right.length - left.length)
  for (const schema of read.entries) {
    const name = typeof schema?.name === 'string' ? schema.name : ''
    if (!name.startsWith(MCP_TOOL_PREFIX)) continue
    const server = ordered.find(candidate => name.startsWith(`${MCP_TOOL_PREFIX}${candidate}__`))
    if (server === undefined) continue
    const rawName = name.slice(`${MCP_TOOL_PREFIX}${server}__`.length)
    byServer.get(server).push({
      name,
      rawName,
      description: typeof schema.description === 'string' ? schema.description : '',
      parameters: schema.parameters ?? { type: 'object' },
    })
  }
  for (const list of byServer.values()) list.sort((left, right) => left.rawName.localeCompare(right.rawName))
  return { tools: byServer }
}

/**
 * Count MCP tools by server without retaining their schemas.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context providing `tools`.
 * @param {Iterable<string>} serverNames managed server names.
 * @returns {Map<string, number>} counts by server.
 */
export function countMcpTools(ctx, serverNames) {
  const { tools } = collectMcpTools(ctx, serverNames)
  const counts = new Map()
  for (const [name, list] of tools) counts.set(name, list.length)
  return counts
}
