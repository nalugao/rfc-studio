import { z } from 'zod'
import { normContent } from '../frontend/src/lib/model.js'
import { checks } from '../frontend/src/lib/checks.js'
import { genMermaid, genSQL } from '../frontend/src/lib/schema.js'
import { toMarkdown } from '../frontend/src/lib/markdown.js'
import { genOpenApi } from '../frontend/src/lib/gen/openapi.js'
import * as ops from './ops.js'

const INSTRUCTIONS = `Ferramentas para ler e editar projetos do RFC Studio, onde cada projeto é uma RFC: contexto (problema, garantias, solução), banco de dados, endpoints, fluxos (diagramas de sequência) e catálogo de erros.
Como trabalhar:
- Comece com listar_projetos ou abrir_projeto. Tudo é referenciado por NOME (tabela, coluna, "MÉTODO /caminho", código de erro, nome do fluxo), nunca por id.
- Ordem que evita erros: contexto → tabelas → relações → erros → endpoints (que citam tabelas e códigos de erro) → fluxos.
- Toda edição é salva na hora no app da pessoa. Antes de uma mudança grande, use salvar_versao para ela poder voltar.
- No fim, rode ver_pendencias e resolva ou comente o que faltar.
- Escreva os textos da RFC no idioma da pessoa (normalmente português do Brasil).`

const ok = (text) => ({ content: [{ type: 'text', text }] })
const bad = (text) => ({ content: [{ type: 'text', text }], isError: true })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const projectArg = z.string().describe('Nome do projeto (ou parte única dele) ou o id')
const column = z.object({
  name: z.string().describe('Nome da coluna'),
  type: z.string().optional().describe('Tipo SQL, ex.: BIGSERIAL, UUID, VARCHAR(120), TIMESTAMPTZ, NUMERIC(15,2)'),
  pk: z.boolean().optional(),
  notNull: z.boolean().optional(),
  unique: z.boolean().optional(),
  autoIncrement: z.boolean().optional(),
  default: z.string().nullable().optional().describe('Expressão SQL do DEFAULT, ex.: now(); null tira'),
  note: z.string().optional(),
  from: z.string().optional().describe('Nome atual, quando for para renomear a coluna'),
  allowedValues: z.array(z.string()).optional().describe('Valores permitidos (gera CHECK coluna IN (...)); [] tira a restrição'),
})

export function buildServer(McpServer, api) {
  const server = new McpServer({ name: 'rfc-studio', version: '0.1.0' }, { instructions: INSTRUCTIONS })

  async function resolve(arg) {
    if (UUID.test(arg)) return arg
    const list = await api.projects()
    const n = arg.trim().toLowerCase()
    const exact = list.filter((p) => p.name.toLowerCase() === n)
    const hits = exact.length ? exact : list.filter((p) => p.name.toLowerCase().includes(n))
    if (hits.length === 1) return hits[0].id
    if (!hits.length) throw new ops.OpsError(`Nenhum projeto com "${arg}". Projetos: ${list.map((p) => p.name).join(', ') || 'nenhum'}.`)
    throw new ops.OpsError(`Mais de um projeto com "${arg}": ${hits.map((p) => p.name).join(', ')}. Use o nome completo.`)
  }

  /** Lê, altera e grava com a trava de versão; se alguém gravou no meio, tenta de novo. */
  async function mutate(arg, fn) {
    const id = await resolve(arg)
    for (let i = 0; ; i++) {
      const p = await api.project(id)
      const content = normContent(p.content)
      const meta = { name: p.name, folderId: p.folderId || null }
      const message = fn(content, meta)
      try {
        await api.save(id, { name: meta.name, folderId: meta.folderId, content, version: p.version })
        const pend = checks(content)
        return `${message}\nPendências na RFC: ${pend.length}${pend.length ? ' (veja com ver_pendencias)' : ''}.`
      } catch (e) {
        if (e.code !== 'RS000202' || i >= 2) throw e
      }
    }
  }

  const tool = (name, title, description, inputSchema, run, annotations = {}) =>
    server.registerTool(name, { title, description, inputSchema, annotations }, async (args) => {
      try {
        return ok(await run(args))
      } catch (e) {
        return bad(e.message || String(e))
      }
    })
  const READ = { readOnlyHint: true }

  /* ---------- leitura ---------- */
  tool('listar_projetos', 'Listar projetos', 'Lista os projetos da pessoa, com pasta e data da última mudança.', {}, async () => {
    const [list, folders] = await Promise.all([api.projects(), api.folders()])
    if (!list.length) return 'Nenhum projeto ainda. Crie um com criar_projeto.'
    const fname = (id) => folders.find((f) => f.id === id)?.name || 'sem pasta'
    return list.map((p) => `- ${p.name} (${fname(p.folderId)}; alterado em ${new Date(p.updatedAt).toLocaleString('pt-BR')})`).join('\n')
  }, READ)

  tool('abrir_projeto', 'Abrir projeto', 'Mostra o projeto inteiro. format "resumo" (padrão) é estruturado e usa os nomes que as outras ferramentas aceitam; "markdown" é o documento da RFC como a pessoa vê.', {
    project: projectArg,
    format: z.enum(['resumo', 'markdown']).optional(),
  }, async ({ project, format = 'resumo' }) => {
    const p = await api.project(await resolve(project))
    const content = normContent(p.content)
    if (format === 'markdown') return toMarkdown(p.name, content)
    return JSON.stringify(ops.summary(p.name, content), null, 1)
  }, READ)

  tool('ver_pendencias', 'Ver pendências', 'O que ainda falta na RFC, como a lista "pendências antes do código" do app.', { project: projectArg }, async ({ project }) => {
    const p = await api.project(await resolve(project))
    const pend = checks(normContent(p.content))
    const tab = { contexto: 'Contexto', banco: 'Banco de dados', endpoints: 'Endpoints', fluxos: 'Fluxos', erros: 'Erros' }
    return pend.length ? pend.map((x) => `- [${tab[x.tab] || x.tab}] ${x.msg}`).join('\n') : 'Nenhuma pendência: a RFC está completa.'
  }, READ)

  tool('exportar', 'Exportar', 'Gera texto a partir do projeto: sql (CREATE TABLE no dialeto do projeto, serve como migração Flyway), openapi (YAML), markdown (o documento) ou mermaid (diagrama ER).', {
    project: projectArg,
    format: z.enum(['sql', 'openapi', 'markdown', 'mermaid']),
  }, async ({ project, format }) => {
    const p = await api.project(await resolve(project))
    const c = normContent(p.content)
    return { sql: () => genSQL(c.schema, p.name), openapi: () => genOpenApi(p.name, c), markdown: () => toMarkdown(p.name, c), mermaid: () => genMermaid(c.schema) }[format]()
  }, READ)

  /* ---------- projeto ---------- */
  tool('criar_projeto', 'Criar projeto', 'Cria um projeto em branco (ou a partir do modelo de exemplo, com template "reserva-de-salas"). folder é o nome de uma pasta existente.', {
    name: z.string(),
    folder: z.string().optional(),
    template: z.string().optional(),
  }, async ({ name, folder, template }) => {
    let folderId = null
    if (folder) {
      const fs = await api.folders()
      folderId = fs.find((f) => f.name.toLowerCase() === folder.trim().toLowerCase())?.id || null
      if (!folderId) throw new ops.OpsError(`Pasta "${folder}" não existe. Pastas: ${fs.map((f) => f.name).join(', ') || 'nenhuma'}.`)
    }
    const p = template ? await api.fromTemplate(template, folderId) : await api.create({ name, folderId })
    if (template && name && p.name !== name) await api.save(p.id, { name, folderId, content: p.content, version: p.version })
    return `Projeto "${name || p.name}" criado. Abra no app: ${api.base}/p/${p.id}`
  })

  tool('salvar_versao', 'Salvar versão', 'Guarda uma versão nomeada do estado atual no histórico do projeto (a pessoa pode ver e restaurar no app).', {
    project: projectArg,
    label: z.string().describe('Ex.: "antes do Claude reorganizar o banco"'),
  }, async ({ project, label }) => {
    await api.saveVersion(await resolve(project), label)
    return `Versão "${label}" salva no histórico.`
  })

  /* ---------- contexto ---------- */
  tool('editar_contexto', 'Editar contexto', 'Altera o cabeçalho e o contexto da RFC. Só os campos enviados mudam; listas (garantias, alternativas) são substituídas inteiras. Também ajusta as regras gerais das rotas, o prefixo e o formato da resposta de erro.', {
    project: projectArg,
    name: z.string().optional().describe('Novo nome do projeto'),
    team: z.string().optional(),
    date: z.string().optional().describe('AAAA-MM-DD'),
    version: z.string().optional(),
    status: z.enum(['Rascunho', 'Em revisão', 'Aprovado', 'Implementado']).optional(),
    stack: z.string().optional().describe('Ex.: Java / Spring Boot, Python / FastAPI, Node / NestJS'),
    problem: z.string().optional().describe('Quem usa, o que faz, quem chama, de onde vêm os dados'),
    guarantees: z.array(z.object({ title: z.string(), description: z.string(), ifFails: z.string().optional() })).optional(),
    outOfScope: z.array(z.string()).optional(),
    solution: z.string().optional().describe('Solução macro: entidades, integrações, transações, travas'),
    alternatives: z.array(z.object({ alternative: z.string(), whyNot: z.string() })).optional(),
    challenge: z.object({ what: z.string(), why: z.string(), how: z.string() }).optional(),
    authNote: z.string().optional().describe('Regras que valem para todas as rotas (token, cabeçalhos, paginação)'),
    errorPrefix: z.string().optional().describe('Prefixo dos códigos de erro, ex.: RSV'),
    errorFormat: z.string().optional().describe('JSON de exemplo do corpo de erro'),
  }, ({ project, name, ...rest }) => mutate(project, (c, meta) => {
    const parts = []
    if (name) { meta.name = name; parts.push('Projeto renomeado.') }
    if (Object.values(rest).some((v) => v !== undefined)) parts.push(ops.updateContext(c, rest))
    if (!parts.length) throw new ops.OpsError('Nada para mudar.')
    return parts.join(' ')
  }))

  /* ---------- banco ---------- */
  tool('salvar_tabela', 'Criar ou alterar tabela', 'Cria a tabela se não existir. Colunas enviadas são criadas ou atualizadas (só os campos informados); as outras ficam. Use removeColumns para apagar colunas e column.from para renomear. Chaves estrangeiras se criam com criar_relacao, não aqui.', {
    project: projectArg,
    table: z.string(),
    renameTo: z.string().optional(),
    columns: z.array(column).optional(),
    removeColumns: z.array(z.string()).optional(),
  }, ({ project, table, renameTo, columns, removeColumns }) => mutate(project, (c) => ops.saveTable(c, { name: table, renameTo, columns, removeColumns })))

  tool('remover_tabela', 'Remover tabela', 'Apaga a tabela e as relações com ela.', { project: projectArg, table: z.string() },
    ({ project, table }) => mutate(project, (c) => ops.removeTable(c, table)), { destructiveHint: true })

  tool('criar_relacao', 'Criar relação', 'Cria a chave estrangeira. parent é a tabela referenciada (o lado "um"); child recebe a FK. 1:N e 1:1 criam as colunas da FK em child (uma por parte da chave do pai, se for composta); childColumns dá nomes a elas ou reaproveita colunas existentes. N:N cria a tabela intermediária.', {
    project: projectArg,
    parent: z.string(),
    child: z.string(),
    type: z.enum(['1:N', '1:1', 'N:N']).optional(),
    required: z.boolean().optional().describe('NOT NULL na FK (padrão true)'),
    onDelete: z.enum(['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL']).optional(),
    childColumns: z.array(z.string()).optional(),
  }, ({ project, ...a }) => mutate(project, (c) => ops.addRelation(c, a)))

  tool('remover_relacao', 'Remover relação', 'Tira a chave estrangeira (todas as colunas dela, se for composta). As colunas continuam.', {
    project: projectArg, child: z.string(), column: z.string().describe('Uma coluna da FK'),
  }, ({ project, child, column: col }) => mutate(project, (c) => ops.removeRelation(c, { child, column: col })))

  tool('salvar_chave', 'UNIQUE ou índice', 'Cria (ou atualiza pelo nome) um UNIQUE ou índice de uma ou mais colunas. Em índices, "coluna DESC" ordena decrescente. Para PK use pk nas colunas em salvar_tabela.', {
    project: projectArg, table: z.string(), kind: z.enum(['unique', 'index']), columns: z.array(z.string()), name: z.string().optional(),
  }, ({ project, ...a }) => mutate(project, (c) => ops.saveKey(c, a)))

  tool('remover_chave', 'Remover UNIQUE ou índice', 'Remove pelo nome (como aparece em abrir_projeto).', {
    project: projectArg, table: z.string(), name: z.string(),
  }, ({ project, ...a }) => mutate(project, (c) => ops.removeKey(c, a)))

  tool('salvar_regra', 'Regra CHECK', 'Cria (ou atualiza pelo nome) uma regra CHECK da tabela, uma condição SQL que toda linha cumpre, ex.: "name IS NOT NULL OR description IS NOT NULL". Para limitar uma coluna a uma lista de valores, use allowedValues na coluna (salvar_tabela).', {
    project: projectArg, table: z.string(), expression: z.string(), name: z.string().optional(),
  }, ({ project, ...a }) => mutate(project, (c) => ops.saveCheck(c, a)))

  tool('remover_regra', 'Remover regra CHECK', 'Remove a regra pelo nome (como aparece em abrir_projeto).', {
    project: projectArg, table: z.string(), name: z.string(),
  }, ({ project, ...a }) => mutate(project, (c) => ops.removeCheck(c, a)))

  tool('organizar_tabelas', 'Organizar tabelas', 'Distribui as tabelas em grade no canvas do app.', { project: projectArg },
    ({ project }) => mutate(project, (c) => ops.layout(c)))

  /* ---------- erros ---------- */
  tool('salvar_erro', 'Criar ou alterar erro', 'Cria um erro no catálogo (sem code, usa o próximo código livre com o prefixo do projeto) ou atualiza um existente pelo code.', {
    project: projectArg, code: z.string().optional(), http: z.string().optional().describe('Status HTTP, ex.: 404'), title: z.string().optional().describe('Mensagem curta'), when: z.string().optional().describe('Quando acontece'),
  }, ({ project, ...a }) => mutate(project, (c) => ops.saveError(c, a)))

  tool('remover_erro', 'Remover erro', 'Tira o erro do catálogo (e das saídas que o usavam).', { project: projectArg, code: z.string() },
    ({ project, code }) => mutate(project, (c) => ops.removeError(c, code)), { destructiveHint: true })

  /* ---------- endpoints ---------- */
  tool('salvar_endpoint', 'Criar ou alterar endpoint', 'Cria ou atualiza a rota (identificada por method + path). tables e outputs, quando enviados, substituem os atuais. errorCode precisa existir no catálogo (crie com salvar_erro).', {
    project: projectArg,
    method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
    path: z.string().describe('Ex.: /rooms/{room_key}'),
    newMethod: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).optional(),
    newPath: z.string().optional(),
    does: z.string().optional().describe('Responsabilidade: o que faz e o que nunca deixa acontecer'),
    input: z.string().optional().describe('Só os campos que importam'),
    auth: z.enum(['token', 'open']).optional(),
    tables: z.array(z.object({ table: z.string(), access: z.enum(['read', 'write', 'readwrite']) })).optional(),
    outputs: z.array(z.object({ status: z.string().optional(), errorCode: z.string().optional(), when: z.string().optional() })).optional(),
  }, ({ project, ...a }) => mutate(project, (c) => ops.saveEndpoint(c, a)))

  tool('remover_endpoint', 'Remover endpoint', 'Apaga a rota.', { project: projectArg, endpoint: z.string().describe('"MÉTODO /caminho"') },
    ({ project, endpoint }) => mutate(project, (c) => ops.removeEndpoint(c, endpoint)), { destructiveHint: true })

  /* ---------- fluxos ---------- */
  tool('salvar_fluxo', 'Criar ou alterar fluxo', 'Diagrama de sequência, identificado pelo nome. participants e steps, quando enviados, substituem os atuais; participantes citados nos passos entram sozinhos. Passos: call (chamada de from para to), return (resposta), self (interno em from), note (nota sobre from, ou from e to), opt/alt/loop (abre bloco, text é a condição), else (senão), end (fecha bloco).', {
    project: projectArg,
    name: z.string(),
    renameTo: z.string().optional(),
    kind: z.enum(['feliz', 'falha', 'alt']).optional().describe('Caminho feliz, falha ou alternativo'),
    endpoint: z.string().optional().describe('"MÉTODO /caminho" da rota que o fluxo detalha'),
    participants: z.array(z.string()).optional(),
    steps: z.array(z.object({
      kind: z.enum(['call', 'return', 'self', 'note', 'opt', 'alt', 'loop', 'else', 'end']),
      from: z.string().optional(), to: z.string().optional(), text: z.string().optional(),
    })).optional(),
    explanation: z.array(z.string()).optional().describe('Explicação passo a passo, um item por passo'),
  }, ({ project, ...a }) => mutate(project, (c) => ops.saveFlow(c, a)))

  tool('remover_fluxo', 'Remover fluxo', 'Apaga o fluxo.', { project: projectArg, name: z.string() },
    ({ project, name }) => mutate(project, (c) => ops.removeFlow(c, name)), { destructiveHint: true })

  return server
}
