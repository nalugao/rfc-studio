const TOKEN_KEY = 'rfcstudio:token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

/** Erro da API no formato do catálogo: { code, message, details, extra }. */
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || `Erro ${status}`)
    this.status = status
    this.code = body?.code || null
    this.details = body?.details || []
    this.extra = body?.extra || {}
  }
}

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn)

async function request(method, path, body, { anonymous = false } = {}) {
  const headers = { Accept: 'application/json' }
  const token = anonymous ? null : tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let res
  try {
    res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined })
  } catch {
    throw new ApiError(0, { code: 'NETWORK', message: 'Sem conexão com o servidor' })
  }
  if (res.status === 204) return null
  const text = await res.text()
  const data = text ? safeJson(text) : null
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized()
    throw new ApiError(res.status, data)
  }
  return data
}

function safeJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return { message: text }
  }
}

export const api = {
  config: () => request('GET', '/api/config'),
  // Link só leitura. A leitura pública vai sem token: um token vencido não pode atrapalhar quem só quer ler.
  versions: (id) => request('GET', `/api/projects/${id}/versions`),
  version: (id, vid) => request('GET', `/api/projects/${id}/versions/${vid}`),
  saveVersion: (id, label) => request('POST', `/api/projects/${id}/versions`, { label }),
  restoreVersion: (id, vid, version) => request('POST', `/api/projects/${id}/versions/${vid}/restore`, { version }),
  tokens: () => request('GET', '/api/tokens'),
  createToken: (name) => request('POST', '/api/tokens', { name }),
  revokeToken: (id) => request('DELETE', `/api/tokens/${id}`),
  share: (id) => request('GET', `/api/projects/${id}/share`),
  enableShare: (id) => request('POST', `/api/projects/${id}/share`),
  disableShare: (id) => request('DELETE', `/api/projects/${id}/share`),
  publicProject: (token) => request('GET', `/api/public/projects/${encodeURIComponent(token)}`, undefined, { anonymous: true }),
  register: (b) => request('POST', '/api/auth/register', b),
  login: (b) => request('POST', '/api/auth/login', b),
  me: () => request('GET', '/api/auth/me'),

  folders: () => request('GET', '/api/folders'),
  createFolder: (name) => request('POST', '/api/folders', { name }),
  renameFolder: (id, name) => request('PUT', `/api/folders/${id}`, { name }),
  deleteFolder: (id) => request('DELETE', `/api/folders/${id}`),

  projects: () => request('GET', '/api/projects'),
  project: (id) => request('GET', `/api/projects/${id}`),
  createProject: (b) => request('POST', '/api/projects', b),
  saveProject: (id, b) => request('PUT', `/api/projects/${id}`, b),
  deleteProject: (id) => request('DELETE', `/api/projects/${id}`),
  duplicateProject: (id) => request('POST', `/api/projects/${id}/duplicate`),

  templates: () => request('GET', '/api/templates'),
  fromTemplate: (key, folderId) => request('POST', `/api/projects/from-template/${key}`, { folderId: folderId || null }),
}
