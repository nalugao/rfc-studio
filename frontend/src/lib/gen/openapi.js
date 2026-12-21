import { errorById, inGeneralRules } from '../errors.js'
import { toYaml } from './yaml.js'

const REASON = { 200: 'OK', 201: 'Criado', 202: 'Aceito', 204: 'Sem conteúdo', 400: 'Requisição inválida', 401: 'Não autenticado', 403: 'Sem permissão', 404: 'Não encontrado', 409: 'Conflito', 410: 'Removido', 422: 'Não processável', 429: 'Muitas requisições', 500: 'Erro interno', 503: 'Indisponível' }

/** "/rooms/:id" ou "/rooms/{id}" → "/rooms/{id}" e a lista de parâmetros. */
export function openapiPath(path) {
  const p = (path || '/').trim().replace(/:([A-Za-z_]\w*)/g, '{$1}')
  const params = [...p.matchAll(/\{([^}]+)\}/g)].map((m) => m[1])
  return { path: p.startsWith('/') ? p : '/' + p, params }
}

const opId = (method, path) =>
  method.toLowerCase() +
  path.split('/').filter(Boolean).map((s) => s.replace(/[{}]/g, '').replace(/^./, (c) => c.toUpperCase()).replace(/[^\w]/g, '')).join('')

/** Esquema a partir de um exemplo JSON (o formato de erro do projeto). */
function schemaOf(v) {
  if (Array.isArray(v)) return { type: 'array', items: v.length ? schemaOf(v[0]) : {} }
  if (v && typeof v === 'object') return { type: 'object', properties: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, schemaOf(x)])) }
  if (typeof v === 'number') return { type: Number.isInteger(v) ? 'integer' : 'number' }
  if (typeof v === 'boolean') return { type: 'boolean' }
  return { type: 'string' }
}

function errorSchema(content) {
  try {
    const ex = JSON.parse(content.errFormat)
    if (ex && typeof ex === 'object' && !Array.isArray(ex)) return { ...schemaOf(ex), example: ex }
  } catch { /* formato livre: usa o padrão */ }
  return { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' } } }
}

/** Corpo de exemplo de um erro, preenchendo code/message no formato do projeto. */
function errorExample(content, x) {
  let base = { code: '', message: '' }
  try {
    const ex = JSON.parse(content.errFormat)
    if (ex && typeof ex === 'object' && !Array.isArray(ex)) base = structuredClone(ex)
  } catch { /* padrão */ }
  if ('code' in base || !('message' in base)) base.code = x.code
  if ('message' in base) base.message = x.title || x.when || x.code
  return base
}

export function genOpenApi(name, content) {
  const r = content.rfc
  const hasToken = content.endpoints.some((e) => e.auth !== 'open')
  const general = content.errors.filter((x) => inGeneralRules(content, x.id))
  const paths = {}
  for (const e of content.endpoints) {
    const { path, params } = openapiPath(e.path)
    const responses = {}
    const outs = [...e.outs]
    if (e.auth !== 'open') for (const x of general) if (!outs.some((o) => o.err === x.id)) outs.push({ status: x.http, err: x.id, when: x.when })
    for (const o of outs) {
      const status = String(o.status || '').trim() || 'default'
      const x = errorById(content, o.err)
      const desc = [x?.title, o.when].filter(Boolean).join(' — ') || REASON[status] || 'Resposta'
      const res = (responses[status] = responses[status] || { description: '' })
      res.description = res.description ? `${res.description}; ${desc}` : desc
      if (x) {
        res.content = res.content || { 'application/json': { schema: { $ref: '#/components/schemas/Erro' }, examples: {} } }
        res.content['application/json'].examples[x.code || 'erro'] = { summary: x.title || x.code, value: errorExample(content, x) }
      }
    }
    if (!Object.keys(responses).length) responses.default = { description: 'Resposta não definida na RFC' }
    const op = {
      operationId: opId(e.method, path),
      summary: e.does.split('\n')[0] || undefined,
      description: e.does.includes('\n') ? e.does : undefined,
      security: e.auth === 'open' && hasToken ? [] : undefined,
      parameters: params.length ? params.map((p) => ({ name: p, in: 'path', required: true, schema: { type: 'string' } })) : undefined,
      requestBody: ['POST', 'PUT', 'PATCH'].includes(e.method) ? { description: e.input || 'Corpo da requisição', content: { 'application/json': { schema: { type: 'object' } } } } : undefined,
      responses,
    }
    if (e.method === 'GET' && e.input.trim()) op.description = [op.description, 'Entrada: ' + e.input].filter(Boolean).join('\n\n')
    paths[path] = paths[path] || {}
    paths[path][e.method.toLowerCase()] = op
  }
  const doc = {
    openapi: '3.0.3',
    info: { title: name || 'API', version: r.version || '1.0', description: (r.problem.split('\n')[0] || 'Gerado pelo RFC Studio a partir da RFC.') },
    security: hasToken ? [{ bearerAuth: [] }] : undefined,
    paths,
    components: {
      schemas: { Erro: errorSchema(content) },
      securitySchemes: hasToken ? { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } : undefined,
    },
  }
  return '# Gerado pelo RFC Studio. Os corpos de entrada e saída de sucesso ficam como "object":\n# detalhe os campos aqui ou no código.\n' + toYaml(doc)
}
