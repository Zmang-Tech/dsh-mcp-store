/**
 * Static checks for the dsh-mcp-manager package.
 *
 * Run with `node scripts/validate.mjs`. It verifies the manifest contract the
 * DSH plugin manager and client module loader rely on, the bilingual resources,
 * icons and documentation, and the small set of import edges this dependency-
 * free plugin is allowed to keep. It is not a substitute for the unit tests.
 */

import { readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const failures = []
const notes = []

function read(relative) {
  return readFileSync(join(root, relative), 'utf8')
}

function exists(relative) {
  try {
    return statSync(join(root, relative)).isFile()
  } catch {
    return false
  }
}

function check(condition, message) {
  if (!condition) failures.push(message)
}

const manifest = JSON.parse(read('package.json'))
const PACKAGE_NAME = '@crazynet/dsh-mcp-manager'
check(manifest.name === PACKAGE_NAME, `package name must be "${PACKAGE_NAME}"`)
check(manifest.publishConfig?.access === 'public', 'publishConfig.access must stay public')
check(typeof manifest.version === 'string' && /^\d+\.\d+\.\d+/.test(manifest.version), 'package version must be semver')
check(manifest.license === 'Apache-2.0', 'license must stay Apache-2.0 to match LICENSE')
check(manifest.type === 'module', 'package must be an ES module')
check(exists('LICENSE'), 'LICENSE is missing')
for (const keyword of ['dsh', 'dsh-plugin', 'deepseek-harness']) {
  check(Array.isArray(manifest.keywords) && manifest.keywords.includes(keyword), `keywords must include "${keyword}"`)
}
check(manifest.dsh?.bundle?.patch === './cordis.patch.yml', 'dsh.bundle.patch must name ./cordis.patch.yml')
check(manifest.dsh?.client?.platform === 'web', 'dsh.client.platform must be "web"')
check(manifest.dsh?.client?.immediately === true, 'dsh.client.immediately must be true for the sidebar entry to exist on boot')
check(Array.isArray(manifest.dsh?.client?.inject) && manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-layout'), 'dsh.client.inject must order activation after ui-layout')
check(manifest.exports?.['./client'] === './client.js', 'exports["./client"] must name ./client.js')
check(manifest.exports?.['./icon'] === './icon.svg', 'exports["./icon"] must name ./icon.svg')
check(manifest.exports?.['./locale/*.json'] === './locale/*.json', 'exports["./locale/*.json"] must stay declared')
check(manifest.icon === './icon.svg', 'top-level icon must name ./icon.svg')

const files = Array.isArray(manifest.files) ? manifest.files : []
for (const required of ['index.js', 'client.js', 'lib', 'locale/*.json', 'docs', 'icon.svg', 'cordis.patch.yml', 'README.md', 'README.zh.md', 'LICENSE']) {
  check(files.includes(required), `files must include "${required}"`)
}

const patch = read('cordis.patch.yml')
check(/-\s*insert:/.test(patch), 'cordis.patch.yml must insert a row')
check(new RegExp(`name:\\s*'?${PACKAGE_NAME.replace(/[/@]/g, character => `\\${character}`)}'?\\s*$`, 'm').test(patch), `cordis.patch.yml must mount ${PACKAGE_NAME}`)
check(!/disabled:\s*true/.test(patch), 'the bundle row must stay enabled')

const server = read('index.js')
check(/export const name = 'dsh-mcp-manager'/.test(server), 'index.js must export the plugin name')
check(/export const inject = \[/.test(server), 'index.js must declare required services')
check(/export function apply\(/.test(server), 'index.js must export apply()')

const client = read('client.js')
check(client.startsWith('window.__ModuleLoader__.load({'), 'client.js must register through window.__ModuleLoader__')
check(client.includes(`id: '${PACKAGE_NAME}'`), 'client.js module id must be the package name')
check(/sidebar\.panellist/.test(client), 'client.js must register the sidebar panel entry')
check(/name: 'main'/.test(client), 'client.js must register the main panel component')
check(/__test:/.test(client), 'client.js must expose the __test surface used by the unit tests')
check(!/require\('@deepseek-ai\//.test(client), 'client.js must not import Harness Client packages')
check(!/@deepseek-ai\/dsh-client-ui-primitives/.test(client), 'client.js must not use the Client primitives package')
check(!/document\.body\.appendChild/.test(client), 'client.js must not append to document.body')
check(/ctx\.locale\.register\(NS/.test(client), 'client.js must register its dictionaries through ctx.locale')
check(/--dsw-alias-/.test(client), 'client.js styles must consume theme alias tokens')

// Host-side imports: only Node built-ins and local modules (no Harness packages).
for (const file of ['index.js', 'lib/http.js', 'lib/routes.js', 'lib/state.js', 'lib/plugins.js', 'lib/market.js', 'lib/modelscope.js', 'lib/entries.js', 'lib/tools.js', 'lib/yaml.js']) {
  check(exists(file), `${file} is missing`)
  const source = read(file)
  for (const match of source.matchAll(/^import\s+(?:[^'"]+from\s+)?['"]([^'"]+)['"]/gm)) {
    const specifier = match[1]
    const local = specifier.startsWith('.')
    const builtin = specifier.startsWith('node:')
    check(local || builtin, `${file} imports a non-Node, non-local package: ${specifier}`)
  }
}

// Bilingual display metadata and documentation.
const en = JSON.parse(read('locale/en.json'))
const zh = JSON.parse(read('locale/zh.json'))
for (const locale of [['en', en], ['zh', zh]]) {
  const [name, value] = locale
  check(typeof value.meta?.title === 'string' && value.meta.title !== '', `${name}.json must declare meta.title`)
  check(typeof value.meta?.description === 'string' && value.meta.description.length > 80, `${name}.json must declare a useful meta.description`)
  check(typeof value.meta?.detail === 'string' && value.meta.detail.endsWith('.md'), `${name}.json must declare a Markdown meta.detail`)
  check(exists(value.meta.detail), `${name}.json meta.detail points to a missing file: ${value.meta.detail}`)
}
check(en.meta.detail === 'docs/DETAIL.md', 'English detail document must stay docs/DETAIL.md')
check(zh.meta.detail === 'docs/DETAIL.zh.md', 'Chinese detail document must stay docs/DETAIL.zh.md')
const detailEn = read('docs/DETAIL.md')
const detailZh = read('docs/DETAIL.zh.md')
for (const [label, document] of [['docs/DETAIL.md', detailEn], ['docs/DETAIL.zh.md', detailZh]]) {
  const lines = document.split(/\r?\n/).filter(line => line.trim() !== '')
  check(lines.length === 1, `${label} must contain exactly one image line`)
  check(/^!\[[^\]]+\]\([^)]+\.svg\)$/.test(lines[0] ?? ''), `${label} must reference one local SVG image`)
  const image = /\(([^)]+)\)/.exec(lines[0] ?? '')
  if (image !== null) check(exists(join('docs', image[1])), `${label} references a missing image: ${image[1]}`)
}
for (const document of ['README.md', 'README.zh.md', 'CHANGELOG.md']) {
  check(exists(document), `${document} is missing`)
}
const readmeZh = read('README.zh.md')
check(readmeZh.includes('README.md'), 'README.zh.md must link back to the English README')
check(read('README.md').includes('README.zh.md'), 'README.md must link to the Chinese README')

// Icon: an original SVG image under the size limit.
const icon = read('icon.svg')
check(/^<svg[\s\S]*<\/svg>\s*$/.test(icon.trim()), 'icon.svg must be an SVG document')
check(Buffer.byteLength(icon) <= 256 * 1024, 'icon.svg must stay under 256 KiB')
check(!/<script|onload=|onclick=|href="http/i.test(icon), 'icon.svg must be a static, self-contained image')

// Preview: one self-contained, text-free illustration.
const preview = read('docs/preview.svg')
check(/width="640"\s+height="300"/.test(preview), 'docs/preview.svg must be a 640x300 illustration')
check(!/<text|<foreignObject|<script|<image/.test(preview), 'docs/preview.svg must not use text, foreignObject, script, or embedded images')
check(Buffer.byteLength(preview) <= 1024 * 1024, 'docs/preview.svg must stay under 1 MiB')

if (notes.length > 0) for (const note of notes) console.log(`note: ${note}`)
if (failures.length > 0) {
  console.error(`validate: ${String(failures.length)} problem(s)`)
  for (const failure of failures) console.error(` - ${failure}`)
  process.exit(1)
}
console.log(`validate: ok (${manifest.name}@${manifest.version})`)
