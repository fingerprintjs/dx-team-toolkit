import * as yaml from 'js-yaml'

interface Scope {
  /** @deprecated Use `paths` instead. */
  path?: string
  /** @deprecated Use `paths` instead. */
  methods?: string[]
  /** Map of path to the methods allowed for it. */
  paths?: Record<string, string[]>
}

export type ScopesMap = Record<string, Scope>

export function loadScopes(scopesYaml: string): ScopesMap {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
  return yaml.load(scopesYaml) as ScopesMap
}

/** Returns path -> methods for a scope, supporting both `paths` and the legacy `path` + `methods`. */
export function getScopePaths(scope: Scope): Record<string, string[]> {
  if (scope.paths) {
    return scope.paths
  }
  if (scope.path) {
    return { [scope.path]: scope.methods ?? [] }
  }
  return {}
}
