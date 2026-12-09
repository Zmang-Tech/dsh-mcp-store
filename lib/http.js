/**
 * Small HTTP helpers for the browser-facing JSON API of dsh-mcp-manager.
 *
 * Every route answers one envelope: `{ ok: true, ...data }` or
 * `{ ok: false, error: { code, message, detail? } }`. Handlers receive the raw
 * `Request` registered through `ctx.connection.fetch.register()`.
 */

/** A route failure with a stable machine code and an HTTP status. */
export class ApiError extends Error {
  /**
   * @param {string} code stable machine code, such as `invalid-entry`.
   * @param {string} message human readable diagnostic.
   * @param {{ status?: number, detail?: unknown }} [options] HTTP status and extra detail.
   */
  constructor(code, message, options = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = options.status ?? 400
    this.detail = options.detail
  }
}

/** Serialize any JSON-compatible value as a response. */
export function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

/** Answer a successful envelope. */
export function ok(data = {}, status = 200) {
  return json({ ok: true, ...data }, status)
}

/** Answer a failure envelope for any thrown value. */
export function fail(error) {
  if (error instanceof ApiError) {
    return json({ ok: false, error: { code: error.code, message: error.message, ...(error.detail === undefined ? {} : { detail: error.detail }) } }, error.status)
  }
  const message = error instanceof Error ? error.message : String(error)
  return json({ ok: false, error: { code: 'internal', message } }, 500)
}

/** Wrap a handler so a throw becomes the failure envelope and is logged once. */
export function guarded(handler, logger) {
  return async request => {
    try {
      return await handler(request)
    } catch (error) {
      if (!(error instanceof ApiError)) {
        logger?.error?.(`[dsh-mcp-manager] route ${new URL(request.url).pathname} failed`)
        logger?.error?.(error)
      }
      return fail(error)
    }
  }
}

/** Read a bounded JSON request body; an empty body becomes `{}`. */
export async function readJsonBody(request, limit = 1024 * 1024) {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > limit) {
    throw new ApiError('body-too-large', `request body exceeds ${String(limit)} bytes`, { status: 413 })
  }
  const text = await request.text()
  if (text.trim() === '') return {}
  if (text.length > limit) {
    throw new ApiError('body-too-large', `request body exceeds ${String(limit)} bytes`, { status: 413 })
  }
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    throw new ApiError('invalid-json', `request body is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiError('invalid-json', 'request body must be a JSON object')
  }
  return parsed
}

/** Read one query parameter, trimmed, with an optional bounded length. */
export function queryParam(url, name, maxLength = 512) {
  const value = new URL(url).searchParams.get(name)
  if (value === null) return undefined
  const trimmed = value.trim()
  if (trimmed.length > maxLength) throw new ApiError('invalid-query', `query parameter "${name}" is too long`)
  return trimmed === '' ? undefined : trimmed
}

/** Read an integer query parameter inside bounds with a default. */
export function queryInteger(url, name, fallback, min, max) {
  const raw = new URL(url).searchParams.get(name)
  if (raw === null || raw.trim() === '') return fallback
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new ApiError('invalid-query', `query parameter "${name}" must be an integer between ${String(min)} and ${String(max)}`)
  }
  return value
}

/** Require a non-empty string body field; trims, rejects wrong types and overlong values. */
export function requireString(body, field, maxLength = 256) {
  const value = body[field]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiError('invalid-request', `"${field}" must be a non-empty string`)
  }
  const trimmed = value.trim()
  if (trimmed.length > maxLength) throw new ApiError('invalid-request', `"${field}" is longer than ${String(maxLength)} characters`)
  return trimmed
}
