/**
 * A dependency-free YAML subset used by the configuration editor.
 *
 * The editor edits the MCP server map, a small and regular document: nested
 * block mappings, block sequences of scalars, flow sequences/mappings, quoted
 * or plain scalars, comments, booleans, numbers, and null. Full YAML (anchors,
 * tags, block scalars, multi-document streams) is deliberately rejected with a
 * line-numbered error instead of being misread.
 *
 * This is not a general YAML implementation; it never executes anything and
 * only produces plain JSON-compatible data for the Host to validate.
 */

export class YamlError extends Error {
  /**
   * @param {string} message diagnostic without the position.
   * @param {number} line one-based source line.
   * @param {number} column one-based source column.
   */
  constructor(message, line, column = 1) {
    super(`line ${String(line)}, column ${String(column)}: ${message}`)
    this.name = 'YamlError'
    this.line = line
    this.column = column
  }
}

/** Remove a trailing comment while preserving `#` inside quoted scalars and flow collections. */
function stripComment(text) {
  let quote = null
  let escaped = false
  let depth = 0
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quote !== null) {
      if (quote === '"' && escaped) {
        escaped = false
        continue
      }
      if (quote === '"' && char === '\\') {
        escaped = true
        continue
      }
      if (char === quote) {
        if (quote === "'" && text[index + 1] === "'") {
          index += 1
          continue
        }
        quote = null
      }
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (char === '[' || char === '{') depth += 1
    else if (char === ']' || char === '}') depth = Math.max(0, depth - 1)
    else if (char === '#' && depth === 0 && (index === 0 || /\s/.test(text[index - 1]))) return text.slice(0, index)
  }
  return text
}

/** Split lines into positioned tokens, skipping blanks, comments, and document markers. */
function tokenize(text) {
  const tokens = []
  const rawLines = String(text).split(/\r?\n/)
  let started = false
  for (let index = 0; index < rawLines.length; index += 1) {
    const lineNumber = index + 1
    const raw = rawLines[index]
    if (raw.includes('\t')) {
      // Tabs are valid YAML only in special positions; refuse them so the
      // indentation error is explicit rather than a wrong parse.
      throw new YamlError('tab characters are not supported for indentation; use spaces', lineNumber, raw.indexOf('\t') + 1)
    }
    const withoutComment = stripComment(raw)
    const content = withoutComment.trim()
    if (content === '') continue
    if (content === '---') {
      if (started) throw new YamlError('multiple YAML documents are not supported', lineNumber)
      continue
    }
    if (content === '...') continue
    if (content.startsWith('%')) throw new YamlError('YAML directives are not supported', lineNumber)
    const indent = withoutComment.length - withoutComment.trimStart().length
    tokens.push({ line: lineNumber, indent, text: content, raw: withoutComment })
    started = true
  }
  return tokens
}

/** Match the first mapping colon outside quotes and flow collections. */
function splitKey(text, line) {
  let quote = null
  let escaped = false
  let depth = 0
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quote !== null) {
      if (quote === '"' && escaped) {
        escaped = false
        continue
      }
      if (quote === '"' && char === '\\') {
        escaped = true
        continue
      }
      if (char === quote) {
        if (quote === "'" && text[index + 1] === "'") {
          index += 1
          continue
        }
        quote = null
      }
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (char === '[' || char === '{') depth += 1
    else if (char === ']' || char === '}') depth = Math.max(0, depth - 1)
    else if (char === ':' && depth === 0 && (index + 1 === text.length || /\s/.test(text[index + 1]))) {
      return { key: text.slice(0, index).trim(), rest: text.slice(index + 1).trim() }
    }
  }
  return null
}

const NULLS = new Set(['null', 'Null', 'NULL', '~'])
const TRUES = new Set(['true', 'True', 'TRUE'])
const FALSES = new Set(['false', 'False', 'FALSE'])

/** Parse a quoted scalar, or null when the text is not a quoted scalar. */
function parseQuoted(text, line) {
  const quote = text[0]
  if (quote !== '"' && quote !== "'") return null
  let result = ''
  let index = 1
  for (; index < text.length; index += 1) {
    const char = text[index]
    if (quote === "'") {
      if (char === "'") {
        if (text[index + 1] === "'") {
          result += "'"
          index += 1
          continue
        }
        const rest = text.slice(index + 1).trim()
        if (rest !== '') throw new YamlError(`unexpected text after quoted scalar: ${rest}`, line)
        return result
      }
      result += char
      continue
    }
    if (char === '\\') {
      index += 1
      const escape = text[index]
      if (escape === undefined) throw new YamlError('unterminated escape sequence', line)
      if (escape === 'n') result += '\n'
      else if (escape === 't') result += '\t'
      else if (escape === 'r') result += '\r'
      else if (escape === '"') result += '"'
      else if (escape === '\\') result += '\\'
      else if (escape === '/') result += '/'
      else if (escape === 'u') {
        const hex = text.slice(index + 1, index + 5)
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new YamlError('invalid \\u escape', line)
        result += String.fromCharCode(Number.parseInt(hex, 16))
        index += 4
      } else throw new YamlError(`unsupported escape sequence \\${escape}`, line)
      continue
    }
    if (char === '"') {
      const rest = text.slice(index + 1).trim()
      if (rest !== '') throw new YamlError(`unexpected text after quoted scalar: ${rest}`, line)
      return result
    }
    result += char
  }
  throw new YamlError('unterminated quoted scalar', line)
}

/** Parse a flow collection or scalar expression appearing on one line. */
function parseInline(text, line) {
  const trimmed = text.trim()
  if (trimmed === '') throw new YamlError('expected a value', line)
  if (trimmed.startsWith('!') || trimmed.startsWith('&') || trimmed.startsWith('*')) {
    throw new YamlError('YAML tags, anchors, and aliases are not supported', line)
  }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const reader = { text: trimmed, index: 0, line }
    const value = readFlow(reader)
    skipFlowSpace(reader)
    if (reader.index !== reader.text.length) {
      throw new YamlError(`unexpected text after flow collection: ${reader.text.slice(reader.index)}`, line)
    }
    return value
  }
  return parseScalar(trimmed, line)
}

function skipFlowSpace(reader) {
  while (reader.index < reader.text.length && /\s/.test(reader.text[reader.index])) reader.index += 1
}

function readFlow(reader) {
  skipFlowSpace(reader)
  const char = reader.text[reader.index]
  if (char === '[') {
    reader.index += 1
    const result = []
    skipFlowSpace(reader)
    if (reader.text[reader.index] === ']') {
      reader.index += 1
      return result
    }
    for (;;) {
      result.push(readFlow(reader))
      skipFlowSpace(reader)
      const next = reader.text[reader.index]
      if (next === ',') {
        reader.index += 1
        continue
      }
      if (next === ']') {
        reader.index += 1
        return result
      }
      throw new YamlError('unterminated flow sequence (expected "," or "]")', reader.line)
    }
  }
  if (char === '{') {
    reader.index += 1
    const result = {}
    skipFlowSpace(reader)
    if (reader.text[reader.index] === '}') {
      reader.index += 1
      return result
    }
    for (;;) {
      skipFlowSpace(reader)
      const key = readFlowScalar(reader, true)
      skipFlowSpace(reader)
      if (reader.text[reader.index] !== ':') throw new YamlError('expected ":" in flow mapping', reader.line)
      reader.index += 1
      result[String(key)] = readFlow(reader)
      skipFlowSpace(reader)
      const next = reader.text[reader.index]
      if (next === ',') {
        reader.index += 1
        continue
      }
      if (next === '}') {
        reader.index += 1
        return result
      }
      throw new YamlError('unterminated flow mapping (expected "," or "}")', reader.line)
    }
  }
  return readFlowScalar(reader, false)
}

function readFlowScalar(reader, isKey) {
  skipFlowSpace(reader)
  const start = reader.index
  const text = reader.text
  if (text[start] === '"' || text[start] === "'") {
    const quote = text[start]
    let index = start + 1
    let result = ''
    while (index < text.length) {
      const char = text[index]
      if (quote === "'" && char === "'") {
        if (text[index + 1] === "'") {
          result += "'"
          index += 2
          continue
        }
        reader.index = index + 1
        return result
      }
      if (quote === '"' && char === '\\') {
        const escape = text[index + 1]
        const simple = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', '/': '/' }
        if (escape === 'u') {
          const hex = text.slice(index + 2, index + 6)
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new YamlError('invalid \\u escape in flow scalar', reader.line)
          result += String.fromCharCode(Number.parseInt(hex, 16))
          index += 6
          continue
        }
        if (escape === undefined || simple[escape] === undefined) throw new YamlError('unsupported escape sequence in flow scalar', reader.line)
        result += simple[escape]
        index += 2
        continue
      }
      if (quote === '"' && char === '"') {
        reader.index = index + 1
        return result
      }
      if (quote === "'" && char === '"') {
        result += char
        index += 1
        continue
      }
      result += char
      index += 1
    }
    throw new YamlError('unterminated quoted flow scalar', reader.line)
  }
  while (reader.index < text.length && !/[,}\]\s]/.test(text[reader.index]) && !(isKey && text[reader.index] === ':')) reader.index += 1
  const raw = text.slice(start, reader.index)
  if (raw === '') throw new YamlError('empty flow scalar', reader.line)
  return isKey ? raw : parseScalar(raw, reader.line)
}

/** Convert one plain or quoted scalar into JSON data. */
function parseScalar(text, line) {
  const trimmed = text.trim()
  if (trimmed === '') return null
  const quoted = parseQuoted(trimmed, line)
  if (quoted !== null) return quoted
  if (trimmed.startsWith('!') || trimmed.startsWith('&') || trimmed.startsWith('*')) {
    throw new YamlError('YAML tags, anchors, and aliases are not supported', line)
  }
  if (trimmed === '|' || trimmed === '>' || trimmed.startsWith('|') || trimmed.startsWith('>')) {
    throw new YamlError('block scalars (| and >) are not supported', line)
  }
  if (NULLS.has(trimmed)) return null
  if (TRUES.has(trimmed)) return true
  if (FALSES.has(trimmed)) return false
  if (/^[-+]?(?:\d+|\d*\.\d+)(?:[eE][-+]?\d+)?$/.test(trimmed)) {
    const number = Number(trimmed)
    if (Number.isFinite(number)) return number
  }
  if (/^0x[0-9a-fA-F]+$/.test(trimmed)) return Number.parseInt(trimmed.slice(2), 16)
  if (trimmed === '[]') return []
  if (trimmed === '{}') return {}
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const reader = { text: trimmed, index: 0, line }
    const value = readFlow(reader)
    skipFlowSpace(reader)
    if (reader.index !== reader.text.length) throw new YamlError('unexpected text after flow collection', line)
    return value
  }
  return trimmed
}

/** Indentation of a nested block starting at `index`; null when no nested block follows. */
function nestedIndent(tokens, index, parentIndent, line) {
  const next = tokens[index]
  if (next === undefined || next.indent <= parentIndent) return null
  return next.indent
}

function parseBlock(tokens, index, indent) {
  const first = tokens[index]
  if (first === undefined || first.indent < indent) return { value: null, index }
  if (first.indent > indent) throw new YamlError('unexpected indentation', first.line, first.indent + 1)
  if (first.text === '-' || first.text.startsWith('- ')) return parseSequence(tokens, index, indent)
  return parseMapping(tokens, index, indent)
}

function parseMapping(tokens, index, indent) {
  const result = {}
  let cursor = index
  while (cursor < tokens.length) {
    const token = tokens[cursor]
    if (token.indent < indent) break
    if (token.indent > indent) throw new YamlError('unexpected indentation in mapping', token.line, token.indent + 1)
    if (token.text === '-' || token.text.startsWith('- ')) break
    const split = splitKey(token.text, token.line)
    if (split === null) throw new YamlError(`expected "key: value", got "${token.text}"`, token.line)
    const key = parseKey(split.key, token.line)
    if (Object.hasOwn(result, key)) throw new YamlError(`duplicate key "${key}"`, token.line)
    cursor += 1
    if (split.rest === '') {
      const childIndent = nestedIndent(tokens, cursor, indent, token.line)
      const child = childIndent === null ? { value: null, index: cursor } : parseBlock(tokens, cursor, childIndent)
      result[key] = child.value
      cursor = child.index
    } else {
      result[key] = parseInline(split.rest, token.line)
    }
  }
  return { value: result, index: cursor }
}

function parseKey(text, line) {
  const quoted = parseQuoted(text, line)
  const key = quoted !== null ? quoted : text
  if (key === '') throw new YamlError('mapping key is empty', line)
  if (/[[\]{}]/.test(key)) throw new YamlError(`complex mapping key "${key}" is not supported`, line)
  return key
}

function parseSequence(tokens, index, indent) {
  const result = []
  let cursor = index
  while (cursor < tokens.length) {
    const token = tokens[cursor]
    if (token.indent < indent) break
    if (token.indent > indent) throw new YamlError('unexpected indentation in sequence', token.line, token.indent + 1)
    if (!(token.text === '-' || token.text.startsWith('- '))) break
    const rest = token.text === '-' ? '' : token.text.slice(2).trim()
    cursor += 1
    if (rest === '') {
      const childIndent = nestedIndent(tokens, cursor, indent, token.line)
      const child = childIndent === null ? { value: null, index: cursor } : parseBlock(tokens, cursor, childIndent)
      result.push(child.value)
      cursor = child.index
      continue
    }
    const split = splitKey(rest, token.line)
    if (split === null || rest.startsWith('[') || rest.startsWith('{') || rest.startsWith('"') || rest.startsWith("'")) {
      result.push(parseInline(rest, token.line))
      continue
    }
    // A sequence item whose first line is a mapping entry: continue the mapping
    // from a virtual token placed at the item's content indentation.
    const mappingIndent = indent + 2
    const virtual = [{ line: token.line, indent: mappingIndent, text: rest, raw: token.raw }]
    let lookahead = cursor
    while (lookahead < tokens.length && tokens[lookahead].indent >= mappingIndent) {
      virtual.push(tokens[lookahead])
      lookahead += 1
    }
    const parsed = parseMapping(virtual, 0, mappingIndent)
    result.push(parsed.value)
    cursor = lookahead
  }
  return { value: result, index: cursor }
}

/**
 * Parse the supported YAML subset.
 * @param {string} text YAML source.
 * @returns {unknown} plain JSON-compatible data; an empty document becomes null.
 * @throws {YamlError} on unsupported or malformed input, with a line position.
 */
export function parseYaml(text) {
  const tokens = tokenize(text)
  if (tokens.length === 0) return null
  const result = parseBlock(tokens, 0, tokens[0].indent)
  if (result.index !== tokens.length) {
    const token = tokens[result.index]
    throw new YamlError('unexpected content after the document root', token.line, token.indent + 1)
  }
  return result.value
}

const SAFE_KEY = /^[A-Za-z_][A-Za-z0-9_.-]*$/

/** Serialize one string for YAML, quoting when a plain scalar would be ambiguous. */
function stringifyString(value) {
  if (value === '') return '""'
  const plain = !/^[\s]|[\s]$/.test(value)
    && !/[\n\r\t]/.test(value)
    && !/(^[-?:,[\]{}#&*!|>'"%@`])/.test(value)
    && !/:\s|\s#|#\s/.test(value)
    && !/^[-+]?(?:\d+|\d*\.\d+)(?:[eE][-+]?\d+)?$/.test(value)
    && !NULLS.has(value) && !TRUES.has(value) && !FALSES.has(value)
  return plain ? value : JSON.stringify(value)
}

function stringifyKey(key) {
  return SAFE_KEY.test(key) ? key : JSON.stringify(key)
}

function scalarText(value) {
  if (value === null || value === undefined) return 'null'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new YamlError('cannot serialize a non-finite number', 1)
    return String(value)
  }
  if (typeof value === 'string') return stringifyString(value)
  throw new YamlError(`cannot serialize a ${typeof value} as a scalar`, 1)
}

const CANONICAL_ENTRY_ORDER = [
  'transport',
  'command',
  'args',
  'env',
  'cwd',
  'url',
  'headers',
  'enabled',
  'startupTimeoutMs',
  'toolCallTimeoutMs',
  'closeTimeoutMs',
  'reconnect',
]

function orderedEntries(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return Object.entries(value ?? {})
  const keys = Object.keys(value)
  const rank = key => {
    const at = CANONICAL_ENTRY_ORDER.indexOf(key)
    return at === -1 ? CANONICAL_ENTRY_ORDER.length : at
  }
  return keys
    .map((key, index) => ({ key, index }))
    .sort((left, right) => rank(left.key) - rank(right.key) || left.index - right.index)
    .map(({ key }) => [key, value[key]])
}

function emitValue(value, indent, lines) {
  const pad = ' '.repeat(indent)
  if (Array.isArray(value)) {
    if (value.length === 0) throw new YamlError('cannot serialize an empty array as a block value', 1)
    for (const item of value) {
      if (item !== null && typeof item === 'object') {
        lines.push(`${pad}-`)
        emitValue(item, indent + 2, lines)
      } else {
        lines.push(`${pad}- ${scalarText(item)}`)
      }
    }
    return
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of orderedEntries(value)) {
      if (Array.isArray(child) && child.length === 0) {
        lines.push(`${pad}${stringifyKey(key)}: []`)
      } else if (isPlainEmptyObject(child)) {
        lines.push(`${pad}${stringifyKey(key)}: {}`)
      } else if (child !== null && typeof child === 'object') {
        lines.push(`${pad}${stringifyKey(key)}:`)
        emitValue(child, indent + 2, lines)
      } else {
        lines.push(`${pad}${stringifyKey(key)}: ${scalarText(child)}`)
      }
    }
    return
  }
  lines.push(`${pad}${scalarText(value)}`)
}

/** True for an empty plain object. */
function isPlainEmptyObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) return false
  return Object.keys(value).length === 0
}

/**
 * Serialize JSON-compatible data as block-style YAML of the supported subset.
 * @param {unknown} value data to serialize.
 * @returns {string} YAML source ending with a newline.
 * @throws {YamlError} for values the subset cannot express.
 */
export function stringifyYaml(value) {
  if (value === null || value === undefined) return 'null\n'
  if (Array.isArray(value) && value.length === 0) return '[]\n'
  if (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0) return '{}\n'
  const lines = []
  emitValue(value, 0, lines)
  return `${lines.join('\n')}\n`
}

/** The comment header shown above an edited server configuration. */
export const CONFIG_HEADER = [
  '# MCP servers managed by dsh-mcp-manager',
  '# Edit the servers below; "servers:" must be a mapping of server name to entry.',
  '# Save validates the whole map through the Host configuration editor.',
].join('\n')

/**
 * Read the server map from an edited configuration document. A document whose
 * root is a mapping with a `servers` mapping uses that map; any other mapping
 * root is treated as the server map itself.
 * @param {string} text YAML or JSON source.
 * @returns {Record<string, unknown>} the server map (empty when the document is empty).
 * @throws {YamlError} when the document is not a mapping-shaped server configuration.
 */
export function parseServerConfig(text) {
  const source = String(text ?? '').trim()
  if (source === '') return {}
  let document
  const jsonLike = source.startsWith('{')
  if (jsonLike) {
    try {
      document = JSON.parse(source)
    } catch (error) {
      throw new YamlError(`invalid JSON: ${error instanceof Error ? error.message : String(error)}`, 1)
    }
  } else {
    document = parseYaml(source)
  }
  if (document === null) return {}
  if (typeof document !== 'object' || Array.isArray(document)) {
    throw new YamlError('the document root must be a mapping of server name to entry', 1)
  }
  if (Object.hasOwn(document, 'servers')) {
    const servers = document.servers
    if (servers === null || servers === undefined) return {}
    if (typeof servers !== 'object' || Array.isArray(servers)) {
      throw new YamlError('"servers" must be a mapping of server name to entry', 1)
    }
    return servers
  }
  return document
}

/**
 * Render a server map as an editable configuration document.
 * @param {Record<string, unknown>} servers effective server map.
 * @returns {string} YAML source with a comment header.
 */
export function formatServerConfig(servers) {
  const document = { servers: servers ?? {} }
  return `${CONFIG_HEADER}\n${stringifyYaml(document)}`
}
