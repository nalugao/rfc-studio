/* Cliente da API do RFC Studio usando um token de acesso pessoal. */
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || `Erro ${status}`)
    this.status = status
    this.code = body?.code
  }
}

export function makeApi({ url, token, fetchImpl = fetch }) {
  const base = url.replace(/\/+$/, '')
  async function request(method, path, body) {
    let res
    try {
      res = await fetchImpl(base + path, {
        method,
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      })
    } catch (e) {
      throw new ApiError(0, { message: `Não consegui falar com o RFC Studio em ${base}: ${e.message}` })
    }
    if (res.status === 204) return null
    const text = await res.text()
    let data = null
    try { data = text ? JSON.parse(text) : null } catch { data = { message: text } }
    if (!res.ok) {
      if (res.status === 401) throw new ApiError(401, { code: data?.code, message: 'Token de acesso inválido ou revogado. Crie outro em "Conectar ao Claude", no RFC Studio.' })
      throw new ApiError(res.status, data)
    }
    return data
  }
  return {
    base,
    me: () => request('GET', '/api/auth/me'),
    folders: () => request('GET', '/api/folders'),
    projects: () => request('GET', '/api/projects'),
    project: (id) => request('GET', `/api/projects/${id}`),
    create: (body) => request('POST', '/api/projects', body),
    fromTemplate: (key, folderId) => request('POST', `/api/projects/from-template/${encodeURIComponent(key)}`, { folderId }),
    save: (id, body) => request('PUT', `/api/projects/${id}`, body),
    saveVersion: (id, label) => request('POST', `/api/projects/${id}/versions`, { label }),
  }
}
