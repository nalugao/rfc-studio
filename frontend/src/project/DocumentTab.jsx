import { slugify } from '../lib/ids.js'
import { genSQL } from '../lib/schema.js'
import { toMarkdown } from '../lib/markdown.js'
import { copyText, downloadText } from '../components/fields.jsx'
import { genOpenApi } from '../lib/gen/openapi.js'
import { RfcPaper, printRfc } from './RfcPaper.jsx'

export function DocumentTab({ project, content: c, pending, toast, goTab }) {
  const md = () => toMarkdown(project.name, c)


  return (
    <div className="vwrap">
      <div className="docbar">
        {pending.length ? (
          <details className="pend" open>
            <summary>{pending.length} pendência{pending.length > 1 ? 's' : ''} antes do código</summary>
            <ul>
              {pending.slice(0, 30).map((p, i) => (
                <li key={i}><button className="lnk" onClick={() => goTab(p.tab)}>{p.msg}</button></li>
              ))}
              {pending.length > 30 && <li>…e mais {pending.length - 30}</li>}
            </ul>
          </details>
        ) : (
          <p className="okmsg">Nenhuma pendência — a RFC está completa.</p>
        )}
        <div className="row">
          <button className="btn pri sm" onClick={() => { printRfc(project.name); toast('Na janela de impressão, escolha "Salvar como PDF"') }}>Baixar PDF</button>
          <button className="btn sm" onClick={async () => toast((await copyText(md())) ? 'Markdown copiado' : 'Não consegui copiar')}>Copiar Markdown</button>
          <button className="btn sm" onClick={() => downloadText(`rfc-${slugify(project.name)}.md`, md())}>Baixar .md</button>
          <button className="btn sm" onClick={async () => toast((await copyText(genSQL(c.schema, project.name))) ? 'SQL copiado' : 'Não consegui copiar')}>Copiar SQL</button>
          {c.endpoints.length > 0 && <button className="btn sm" onClick={() => downloadText(`${slugify(project.name) || 'api'}-openapi.yaml`, genOpenApi(project.name, c), 'application/yaml')}>Baixar OpenAPI</button>}
        </div>
      </div>

      <RfcPaper name={project.name} content={c} />
    </div>
  )
}
