import * as yaml from 'js-yaml'
import { filterSchema } from './filter-schema.ts'
import { loadScopes } from './scopes.ts'

const scopes = loadScopes(`
events:
  path: /events/{request_id}
  methods:
    - get
    - put
visitors:
  path: /visitors/{visitor_id}
  methods:
    - get
    - delete
webhook:
  path: /webhook
  methods:
    - trace
related-visitors:
  path: /related-visitors
  methods:
    - get
`)

const schemaWithVisits = `openapi: 3.0.0
info:
  title: Test,
  version: 1.0.0
paths:
  /visitors/{visitor_id}:
    get:
      parameters:
        - name: visitor_id
          in: path
          required: true
          schema:
            type: string
          example: mcEozNgqhKgmfXx7ZaMW
      responses:
        '200':
          description: Auto generated using Swagger Inspector
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Response'
components:
  schemas:
    Response:
      type: object
      additionalProperties: false
      properties:
        visitorId:
          type: string
      required:
        - visitorId
        - visits
      title: Response
`

const schemaWithRelatedVisitors = `openapi: 3.0.0
info:
  title: Test,
  version: 1.0.0
paths:
  /visitors/{visitor_id}:
    get:
      parameters:
        - name: visitor_id
          in: path
          required: true
          schema:
            type: string
          example: mcEozNgqhKgmfXx7ZaMW
      responses:
        '200':
          description: Auto generated using Swagger Inspector
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Response'

  /related-visitors:
    get:
      tags:
        - Related Visitors
      operationId: getRelatedVisitors
      parameters:
        - name: visitor_id
          in: query
          required: true
          schema:
            type: string
      responses:
        '200':
          description: OK.
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/RelatedVisitorsResponse'
components:
  schemas:
    Response:
      type: object
      additionalProperties: false
      properties:
        visitorId:
          type: string
      required:
        - visitorId
        - visits
      title: Response
    RelatedVisitor:
      type: object
      additionalProperties: false
      required:
        - visitorId
      properties:
        visitorId:
          type: string
          description: >-
            Visitor ID of a browser that originates from the same mobile device
            as the input visitor ID.
    RelatedVisitorsResponse:
      type: object
      additionalProperties: false
      properties:
        relatedVisitors:
          type: array
          items:
            $ref: '#/components/schemas/RelatedVisitor'
      required:
        - relatedVisitors
`
describe('filterSchema', () => {
  it('do nothing', () => {
    const result = filterSchema(schemaWithVisits, scopes, ['visitors', 'events'])
    expect(result).toBe(schemaWithVisits)
  })

  it('remove relatedVisitors', () => {
    const result = filterSchema(schemaWithRelatedVisitors, scopes, ['visitors', 'events', 'webhook'])
    expect(result).toBe(schemaWithVisits)
  })
})

describe('filterSchema with multi-path scopes', () => {
  const multiPathScopes = loadScopes(`
events:
  path: /events/{event_id}
  methods:
    - get
labels:
  paths:
    /labels:
      - post
    /labels/bulk:
      - post
    /label-submissions/{source_id}:
      - get
`)

  const response = { '200': { description: 'OK' } }
  const schema = yaml.dump({
    openapi: '3.0.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/events/{event_id}': { get: { responses: response }, patch: { responses: response } },
      '/labels': { post: { responses: response } },
      '/labels/bulk': { post: { responses: response }, delete: { responses: response } },
      '/label-submissions/{source_id}': { get: { responses: response } },
      '/labels/upload': { post: { responses: response } },
    },
  })

  function filteredPaths(allowedScopes: string[]) {
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
    const result = yaml.load(filterSchema(schema, multiPathScopes, allowedScopes)) as {
      paths: Record<string, Record<string, unknown>>
    }
    return Object.fromEntries(Object.entries(result.paths).map(([path, ops]) => [path, Object.keys(ops)]))
  }

  it('keeps every path and method listed under `paths`', () => {
    expect(filteredPaths(['labels'])).toEqual({
      '/labels': ['post'],
      '/labels/bulk': ['post'],
      '/label-submissions/{source_id}': ['get'],
    })
  })

  it('combines legacy `path` scopes with `paths` scopes', () => {
    expect(filteredPaths(['events', 'labels'])).toEqual({
      '/events/{event_id}': ['get'],
      '/labels': ['post'],
      '/labels/bulk': ['post'],
      '/label-submissions/{source_id}': ['get'],
    })
  })

  it('merges methods when two scopes share a path', () => {
    const scopes = loadScopes(`
read:
  paths:
    /events/{event_id}:
      - get
write:
  path: /events/{event_id}
  methods:
    - patch
`)
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
    const result = yaml.load(filterSchema(schema, scopes, ['read', 'write'])) as {
      paths: Record<string, Record<string, unknown>>
    }
    expect(Object.keys(result.paths)).toEqual(['/events/{event_id}'])
    expect(Object.keys(result.paths['/events/{event_id}'])).toEqual(['get', 'patch'])
  })
})

describe('loadScopes', () => {
  it('normalizes both formats to path -> methods', () => {
    expect(
      loadScopes(`
labels:
  paths:
    /labels: [post]
    /labels/bulk: [post]
webhook:
  path: /webhook
  methods: [post]
`)
    ).toEqual({
      labels: { '/labels': ['post'], '/labels/bulk': ['post'] },
      webhook: { '/webhook': ['post'] },
    })
  })

  it.each([
    ['a non-map document', '- events'],
    ['a scope that is not a map', 'events: /events'],
    ['a scope without paths', 'events: {}'],
    ['mixed formats', 'events: { path: /old, methods: [get], paths: { /new: [post] } }'],
    ['unknown keys', 'events: { path: /events, methods: [get], method: get }'],
    ['methods that are not a list', 'events: { path: /events, methods: get }'],
    ['legacy path without methods', 'events: { path: /events }'],
    ['an unknown method', 'events: { paths: { /events: [gte] } }'],
  ])('rejects %s', (_, scopesYaml) => {
    expect(() => loadScopes(scopesYaml)).toThrow()
  })
})
