/**
 * Read the Host plugin inventory for the sidebar console and toggle bundles or
 * plugin rows through the shipped `ctx.pluginManager` service.
 *
 * The Plugins panel in the console is a compact projection of the same
 * management service the built-in Plugins page uses, so enablement changes go
 * through the profile patch rather than touching files here.
 */

/** Resolve the optional plugin manager service. */
function managerOf(ctx) {
  try {
    return ctx.get('pluginManager')
  } catch {
    return undefined
  }
}

/** Read the localized title fields a client can choose from. */
function pickMeta(meta) {
  if (meta === null || typeof meta !== 'object') return undefined
  const result = {}
  if (meta.title !== undefined) result.title = meta.title
  if (meta.description !== undefined) result.description = meta.description
  if (meta.icon !== undefined) result.icon = meta.icon
  if (meta.error !== undefined) result.error = meta.error
  return Object.keys(result).length === 0 ? undefined : result
}

/**
 * Read plugins and bundles in one snapshot.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @returns {Promise<{ available: boolean, plugins: object[], bundles: object[], summary: object, error?: string }>} inventory projection.
 */
export async function readPluginInventory(ctx) {
  const manager = managerOf(ctx)
  if (manager === undefined) {
    return {
      available: false,
      plugins: [],
      bundles: [],
      summary: { plugins: 0, active: 0, failed: 0, disabled: 0, bundles: 0, bundlesEnabled: 0 },
      error: 'The Host plugin manager service is absent; this profile may not support persistent plugin management.',
    }
  }
  try {
    const [plugins, bundles] = await Promise.all([manager.listPlugins(), manager.listBundles()])
    const projected = plugins.map(plugin => ({
      entryId: String(plugin.entryId),
      moduleName: String(plugin.moduleName),
      enabled: plugin.enabled === true,
      fiberPhase: plugin.fiberPhase ?? null,
      diagnostic: typeof plugin.diagnostic === 'string' ? plugin.diagnostic : undefined,
      patchId: typeof plugin.patchId === 'string' ? plugin.patchId : undefined,
      readOnlyReason: typeof plugin.readOnlyReason === 'string' ? plugin.readOnlyReason : undefined,
      meta: pickMeta(plugin.meta),
    }))
    const projectedBundles = bundles.map(bundle => ({
      name: String(bundle.name),
      version: typeof bundle.version === 'string' ? bundle.version : undefined,
      description: typeof bundle.description === 'string' ? bundle.description : undefined,
      enabled: bundle.enabled === true,
      installed: bundle.installed === true,
      availability: bundle.availability,
      official: bundle.official === true,
      optional: bundle.optional === true,
      removable: bundle.removable === true,
      listedByDefault: bundle.listedByDefault !== false,
      readOnlyReason: typeof bundle.readOnlyReason === 'string' ? bundle.readOnlyReason : undefined,
      error: bundle.error === undefined ? undefined : { code: bundle.error.code, diagnostic: bundle.error.diagnostic },
      meta: pickMeta(bundle.meta),
      rows: Array.isArray(bundle.rows)
        ? bundle.rows.map(row => ({ rowId: String(row.rowId), moduleName: String(row.moduleName), entryId: typeof row.entryId === 'string' ? row.entryId : undefined, meta: pickMeta(row.meta) }))
        : [],
      overrides: Array.isArray(bundle.overrides) ? bundle.overrides.map(String) : [],
    }))
    return {
      available: true,
      plugins: projected,
      bundles: projectedBundles,
      summary: {
        plugins: projected.length,
        active: projected.filter(plugin => plugin.fiberPhase === 'active').length,
        failed: projected.filter(plugin => plugin.fiberPhase === 'failed').length,
        disabled: projected.filter(plugin => !plugin.enabled).length,
        bundles: projectedBundles.length,
        bundlesEnabled: projectedBundles.filter(bundle => bundle.enabled).length,
      },
    }
  } catch (error) {
    return {
      available: false,
      plugins: [],
      bundles: [],
      summary: { plugins: 0, active: 0, failed: 0, disabled: 0, bundles: 0, bundlesEnabled: 0 },
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

/**
 * Enable or disable one bundle or one Loader row through the profile patch.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {{ action: 'bundle'|'plugin', target: string, enabled: boolean }} request change request.
 * @returns {Promise<object>} the service change result (saved plus runtime outcome).
 */
export async function changePluginEnablement(ctx, request) {
  const manager = managerOf(ctx)
  if (manager === undefined) throw new Error('The Host plugin manager service is absent.')
  if (request.action === 'bundle') {
    if (typeof manager.setBundleEnabled !== 'function') throw new Error('This Host does not support bundle enablement changes.')
    return await manager.setBundleEnabled(request.target, request.enabled === true)
  }
  if (request.action === 'plugin') {
    if (typeof manager.setPluginEnabled !== 'function') throw new Error('This Host does not support plugin row enablement changes.')
    // DSH's setPluginEnabled resolves a Loader entry by entryId. Older clients
    // sent the row's profile patch id, so resolve that legacy target too.
    let target = request.target
    if (typeof manager.listPlugins === 'function') {
      try {
        const plugins = await manager.listPlugins()
        if (Array.isArray(plugins)) {
          const row = plugins.find(plugin => plugin?.entryId === target) ?? plugins.find(plugin => plugin?.patchId === target)
          if (row !== undefined && typeof row.entryId === 'string' && row.entryId !== '') target = row.entryId
        }
      } catch {
        // Keep the caller's target; setPluginEnabled reports its own refusal.
      }
    }
    return await manager.setPluginEnabled(target, request.enabled === true)
  }
  throw new Error(`unknown plugin action "${String(request.action)}"`)
}
