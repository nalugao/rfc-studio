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

  const groups = [
    ['Entidades', files.filter((f) => f.path.includes('/domain/'))],
    ['Repositórios', files.filter((f) => f.path.includes('/repository/'))],
  ]
  const fileName = (p) => p.split('/').pop()

  return (
    <div className="cpane">
      <p className="small">
        Stack do projeto: <b>{stack || 'não definida'}</b>.{' '}
        <button className="lnk" onClick={() => goTab('contexto')}>{stack ? 'Mudar em Contexto' : 'Definir em Contexto'}</button>
      </p>

      <section className="cpsec">
        <h3>Migração Flyway</h3>
        <p className="small">O SQL deste projeto no dialeto escolhido na aba SQL, pronto para <code>src/main/resources/db/migration</code>. Serve para qualquer linguagem que use Flyway.</p>
        <div><button className="btn pri sm" disabled={!schema.tables.length} onClick={() => downloadText('V1__init.sql', sql + '\n', 'application/sql')}>Baixar V1__init.sql</button></div>
      </section>

      <section className="cpsec">
        <h3>Spring Boot (JPA)</h3>
        <p className="small">Uma <code>@Entity</code> por tabela, <code>@EmbeddedId</code> para PK composta e um <code>JpaRepository</code> por entidade. O .zip leva a migração junto, e o Hibernate confere tudo ao subir com <code>ddl-auto=validate</code>.</p>
        {!isSpring(stack) && <p className="small">{stack ? `Ainda não há gerador para ${stack}. ` : ''}Por enquanto, o único gerador é o de Spring Boot; geradores de outras stacks podem ser contribuídos no repositório.</p>}
        <label className="fld"><span>Pacote base</span><input className="mono" value={pkg} onChange={(e) => setPkg(e.target.value.trim())} spellCheck={false} /></label>
        <div className="row">
          <label className="chk"><input type="checkbox" checked={lombok} onChange={(e) => setLombok(e.target.checked)} />Usar Lombok</label>
          <button className="btn pri sm" disabled={!schema.tables.length} onClick={zip}>Baixar .zip</button>
        </div>
      </section>

      {files.length > 0 && (
        <section className="cpsec">
          <h3>Arquivos gerados</h3>
          <p className="small">Clique para ver o código e copiar só um arquivo.</p>
          {groups.map(([label, fs]) => fs.length > 0 && (
            <div key={label}>
              <p className="cpgroup">{label}</p>
              <ul className="files">
                {fs.map((f) => (
                  <li key={f.path}>
                    <button className={open === f.path ? 'on' : ''} aria-expanded={open === f.path} onClick={() => setOpen(open === f.path ? null : f.path)}>
                      <span>{fileName(f.path)}</span>
                      <span className="fsz">{f.text.split('\n').length} linhas</span>
                    </button>
                    {open === f.path && (
                      <div className="fprev">
                        <div className="row between">
                          <span className="small">{short(f.path)}</span>
                          <button className="btn sm" onClick={async () => toast((await copyText(f.text)) ? 'Arquivo copiado' : 'Não consegui copiar')}>Copiar</button>
                        </div>
                        <pre className="code">{f.text}</pre>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      {!schema.tables.length && <p className="small">Modele pelo menos uma tabela para gerar código.</p>}
    </div>
  )
}
