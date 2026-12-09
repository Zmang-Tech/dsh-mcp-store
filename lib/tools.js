/**
 * Read the MCP tools currently registered on the Host tool registry.
 *
 * `dsh-mcp-client` names every bridged tool `mcp__<serverName>__<rawName>`, so
 * the live schemas are the authoritative list of what a server provides right
 * now. The registry is read at request time; nothing is cached here.
 */

/** Every MCP tool's public name starts with this prefix. */
const MCP_TOOL_PREFIX = 'mcp__'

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
  let schemas
  try {
    const registry = ctx.tools
    if (registry === undefined || typeof registry.schemas !== 'function') {
      return { tools: byServer, error: 'the Host tool registry is unavailable' }
    }
    schemas = registry.schemas()
  } catch (error) {
    return { tools: byServer, error: error instanceof Error ? error.message : String(error) }
  }
  if (!Array.isArray(schemas)) return { tools: byServer, error: 'the Host tool registry returned no schema list' }
  // Longest name first so `a_b` wins over `a` for `mcp__a_b__tool`.
  const ordered = [...names].sort((left, right) => right.length - left.length)
  for (const schema of schemas) {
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
