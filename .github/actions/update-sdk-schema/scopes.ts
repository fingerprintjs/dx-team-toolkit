import * as yaml from 'js-yaml'

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'] as const
export type HttpMethod = (typeof HTTP_METHODS)[number]

/** Scope name -> path -> allowed methods. */
export type ScopesMap = Record<string, Record<string, HttpMethod[]>>

/**
 * Parses `scopes.yaml`. Each scope uses either `paths` (path -> methods)
 * or the legacy `path` + `methods`. Throws on any other shape.
 */
export function loadScopes(scopesYaml: string): ScopesMap {
  const raw = yaml.load(scopesYaml)
  if (!isObject(raw)) {
    throw new Error('scopes.yaml must be a map of scope names')
  }

  const entries = Object.entries(raw).map(([name, scope]) => [name, parseScope(name, scope)])
  return Object.fromEntries(entries)
}

function parseScope(name: string, scope: unknown): Record<string, HttpMethod[]> {
  if (!isObject(scope)) {
    throw new Error(`Scope "${name}" must be a map`)
  }
  const { paths, path, methods, ...rest } = scope
  const extraKeys = Object.keys(rest)
  if (extraKeys.length) {
    throw new Error(`Scope "${name}" has unknown keys: ${extraKeys.join(', ')}`)
  }

  if (paths !== undefined) {
    if (path !== undefined || methods !== undefined) {
      throw new Error(`Scope "${name}" mixes \`paths\` with legacy \`path\`/\`methods\``)
    }
    if (!isObject(paths)) {
      throw new Error(`Scope "${name}": \`paths\` must be a map of path to methods`)
    }

    const entries = Object.entries(paths).map(([p, m]) => [p, parseMethods(`Scope "${name}", path "${p}"`, m)])
    return Object.fromEntries(entries)
  }

  if (typeof path !== 'string') {
    throw new Error(`Scope "${name}" must define \`paths\` or \`path\` + \`methods\``)
  }

  return { [path]: parseMethods(`Scope "${name}"`, methods) }
}

function parseMethods(where: string, methods: unknown): HttpMethod[] {
  if (!Array.isArray(methods)) {
    throw new Error(`${where}: methods must be a list`)
  }
  return methods.map((method) => {
    if (!HTTP_METHODS.includes(method)) {
      throw new Error(`${where}: unknown method "${method}", expected one of ${HTTP_METHODS.join(', ')}`)
    }
    return method
  })
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
