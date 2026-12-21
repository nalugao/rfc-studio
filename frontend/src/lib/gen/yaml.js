/* YAML mínimo: escalares sempre entre aspas JSON (YAML válido), listas e objetos em bloco. */
const scalar = (v) => (typeof v === 'string' ? JSON.stringify(v) : v === null || v === undefined ? 'null' : String(v))
const key = (k) => (/^[A-Za-z_][\w.-]*$/.test(k) ? k : JSON.stringify(k))
const isObj = (v) => v && typeof v === 'object'
const empty = (v) => (Array.isArray(v) ? '[]' : '{}')

export function toYaml(v, ind = '') {
  if (Array.isArray(v)) {
    if (!v.length) return ind + '[]\n'
    return v.map((x) => (isObj(x) && Object.keys(x).length ? `${ind}-\n${toYaml(x, ind + '  ')}` : `${ind}- ${isObj(x) ? empty(x) : scalar(x)}\n`)).join('')
  }
  return Object.entries(v)
    .filter(([, x]) => x !== undefined)
    .map(([k, x]) => (isObj(x) && Object.keys(x).length ? `${ind}${key(k)}:\n${toYaml(x, ind + '  ')}` : `${ind}${key(k)}: ${isObj(x) ? empty(x) : scalar(x)}\n`))
    .join('')
}
