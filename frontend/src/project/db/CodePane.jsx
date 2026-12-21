import { useMemo, useState } from 'react'
import { genSQL } from '../../lib/schema.js'
import { SPRING_README, genSpring } from '../../lib/gen/spring.js'
import { makeZip } from '../../lib/zip.js'
import { slugify } from '../../lib/ids.js'
import { copyText, downloadBytes, downloadText } from '../../components/fields.jsx'

const pkgKey = (id) => `rfcstudio:pkg:${id}`
const isSpring = (stack) => /spring/i.test(stack || '')

/** Exportar código: migração Flyway (qualquer stack) e entidades JPA (Spring Boot). */
export function CodePane({ project, content, toast, goTab }) {
  const schema = content.schema
  const stack = content.rfc.stack
  const slug = slugify(project.name).replace(/-/g, '') || 'app'
  const [pkg, setPkgState] = useState(() => localStorage.getItem(pkgKey(project.id)) || `com.exemplo.${/^\d/.test(slug) ? 'app' + slug : slug}`)
  const [lombok, setLombok] = useState(false)
  const [open, setOpen] = useState(null)
  const setPkg = (v) => { setPkgState(v); localStorage.setItem(pkgKey(project.id), v) }

  const sql = genSQL(schema, project.name)
  const files = useMemo(() => genSpring(schema, { pkg, lombok }), [schema, pkg, lombok])
  const shown = files.find((f) => f.path === open)
  const short = (p) => p.replace(/^src\/main\/java\/.*?\/(domain|repository)\//, '$1/')

  function zip() {
    const all = [
      { path: 'src/main/resources/db/migration/V1__init.sql', text: sql + '\n' },
      ...files,
      { path: 'LEIA-ME.txt', text: SPRING_README(pkg) },
    ]
    downloadBytes(`${slugify(project.name) || 'rfc'}-spring.zip`, makeZip(all), 'application/zip')
    toast(`${all.length} arquivos baixados`)
  }

  return (
    <>
      <p className="small">
        Stack do projeto: <b>{stack || 'não definida'}</b>.{' '}
        <button className="lnk" onClick={() => goTab('contexto')}>{stack ? 'Mudar em Contexto' : 'Definir em Contexto'}</button>
      </p>

      <h3>Migração Flyway</h3>
      <p className="small">O SQL deste projeto no dialeto escolhido na aba SQL, pronto para <code>src/main/resources/db/migration</code>. Serve para qualquer linguagem que use Flyway.</p>
      <div className="row">
        <button className="btn pri sm" disabled={!schema.tables.length} onClick={() => downloadText('V1__init.sql', sql + '\n', 'application/sql')}>Baixar V1__init.sql</button>
      </div>

      <h3 className="mt">Spring Boot (JPA)</h3>
      {!isSpring(stack) && <p className="small">{stack ? `Ainda não há gerador para ${stack}; ` : ''}o gerador disponível é o de Spring Boot. Geradores de outras stacks podem ser contribuídos no repositório.</p>}
      <p className="small">Uma <code>@Entity</code> por tabela, <code>@EmbeddedId</code> para PK composta e um <code>JpaRepository</code> por entidade. O .zip leva a migração junto, e o Hibernate confere tudo ao subir com <code>ddl-auto=validate</code>.</p>
      <label className="fld"><span>Pacote base</span><input className="mono" value={pkg} onChange={(e) => setPkg(e.target.value.trim())} spellCheck={false} /></label>
      <label className="chk mt"><input type="checkbox" checked={lombok} onChange={(e) => setLombok(e.target.checked)} />Usar Lombok (sem getters e setters escritos)</label>
      <div className="row mt">
        <button className="btn pri sm" disabled={!schema.tables.length} onClick={zip}>Baixar .zip</button>
      </div>
      {files.length > 0 && (
        <ul className="files">
          {files.map((f) => (
            <li key={f.path}>
              <button className={'lnk' + (open === f.path ? ' on' : '')} aria-expanded={open === f.path} onClick={() => setOpen(open === f.path ? null : f.path)}>{short(f.path)}</button>
            </li>
          ))}
        </ul>
      )}
      {shown && (
        <>
          <div className="row between mt">
            <b className="small">{short(shown.path)}</b>
            <button className="btn sm" onClick={async () => toast((await copyText(shown.text)) ? 'Arquivo copiado' : 'Não consegui copiar')}>Copiar</button>
          </div>
          <pre className="code">{shown.text}</pre>
        </>
      )}
      {!schema.tables.length && <p className="small">Modele pelo menos uma tabela para gerar código.</p>}
    </>
  )
}
