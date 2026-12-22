import { checkName, findCol, keyName, needsQuote, pkCols, relations, singular, valuesCheckName } from '../schema.js'

/*
 * Entidades JPA + repositories (Spring Boot 3, jakarta.persistence) a partir do schema.
 * Regras:
 *  - PK simples → @Id; PK composta → classe @Embeddable XxxId e @EmbeddedId.
 *  - FK que não faz parte da PK → @ManyToOne/@OneToOne dona das colunas (@JoinColumn).
 *  - FK com coluna na PK → as colunas continuam campos simples (dentro do Id) e a relação
 *    fica só de leitura (insertable = false, updatable = false). Evita @MapsId frágil.
 *  - Sem @OneToMany do outro lado: é um ponto de partida, não um modelo fechado.
 */

const pascal = (s) => (s || 'x').split(/[^A-Za-z0-9]+/).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join('') || 'X'
const camel = (s) => { const p = pascal(s); return p[0].toLowerCase() + p.slice(1) }
const JAVA_KW = new Set(['abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const', 'continue', 'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float', 'for', 'goto', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native', 'new', 'package', 'private', 'protected', 'public', 'return', 'short', 'static', 'strictfp', 'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try', 'void', 'volatile', 'while', 'record', 'var', 'yield'])
const field = (s) => { let f = camel(s); if (/^\d/.test(f)) f = '_' + f; return JAVA_KW.has(f) ? f + 'Value' : f }
export const className = (t) => { let c = pascal(singular(t.name)); if (/^\d/.test(c)) c = 'T' + c; return c }
const dbName = (n) => (needsQuote(n) ? '`' + n + '`' : n)
const str = (s) => JSON.stringify(s)

/** Tipo Java (e imports) para o tipo SQL da coluna. */
export function javaType(sqlType) {
  const u = (sqlType || 'TEXT').toUpperCase().trim()
  const base = u.replace(/\(.*$/, '').trim()
  const m = {
    BIGINT: 'Long', BIGSERIAL: 'Long', INT8: 'Long',
    INT: 'Integer', INTEGER: 'Integer', SERIAL: 'Integer', INT4: 'Integer', MEDIUMINT: 'Integer',
    SMALLINT: 'Short', TINYINT: 'Short', INT2: 'Short',
    BOOLEAN: 'Boolean', BOOL: 'Boolean', BIT: 'Boolean',
    UUID: 'UUID',
    DATE: 'LocalDate', TIME: 'LocalTime', TIMESTAMP: 'LocalDateTime', DATETIME: 'LocalDateTime', TIMESTAMPTZ: 'OffsetDateTime',
    NUMERIC: 'BigDecimal', DECIMAL: 'BigDecimal', MONEY: 'BigDecimal',
    REAL: 'Float', FLOAT4: 'Float', FLOAT: 'Double', 'DOUBLE PRECISION': 'Double', DOUBLE: 'Double', FLOAT8: 'Double',
    BYTEA: 'byte[]', BLOB: 'byte[]',
  }[base]
  if (u.startsWith('TIMESTAMP WITH TIME ZONE')) return 'OffsetDateTime'
  return m || 'String'
}
const IMPORT = { UUID: 'java.util.UUID', LocalDate: 'java.time.LocalDate', LocalTime: 'java.time.LocalTime', LocalDateTime: 'java.time.LocalDateTime', OffsetDateTime: 'java.time.OffsetDateTime', BigDecimal: 'java.math.BigDecimal' }

function columnAnno(c, { inId = false, imports } = {}) {
  const a = [`name = ${str(dbName(c.name))}`]
  if ((c.nn || c.pk) && !inId) a.push('nullable = false')
  if (c.uq && !c.pk) a.push('unique = true')
  const mm = (c.type || '').match(/^(?:VAR)?CHAR(?:ACTER)?(?: VARYING)?\((\d+)\)/i)
  if (mm) a.push(`length = ${mm[1]}`)
  const nm = (c.type || '').match(/^(?:NUMERIC|DECIMAL)\((\d+)\s*,\s*(\d+)\)/i)
  if (nm) a.push(`precision = ${nm[1]}`, `scale = ${nm[2]}`)
  if (/^TEXT$/i.test(c.type)) a.push('columnDefinition = "text"')
  const col = `@Column(${a.join(', ')})`
  if (/^CHAR(?:ACTER)?\(\d+\)$/i.test(c.type || '')) {
    // CHAR(n) é "bpchar" no Postgres: sem isto o ddl-auto=validate recusa a coluna
    imports?.add('org.hibernate.annotations.JdbcTypeCode').add('org.hibernate.type.SqlTypes')
    return `@JdbcTypeCode(SqlTypes.CHAR)\n    ${col}`
  }
  return col
}

/** Gera os arquivos. opts: { pkg, lombok } → [{ path, text }] */
export function genSpring(schema, opts = {}) {
  const pkg = (opts.pkg || 'com.exemplo.app').trim().replace(/[^\w.]/g, '').replace(/^\.+|\.+$/g, '') || 'com.exemplo.app'
  const lombok = !!opts.lombok
  const dir = 'src/main/java/' + pkg.replace(/\./g, '/')
  const rels = relations(schema)
  const names = new Map()
  for (const t of schema.tables) {
    let n = className(t)
    for (let i = 2; [...names.values()].includes(n); i++) n = className(t) + i
    names.set(t.id, n)
  }
  const files = []

  for (const t of schema.tables) {
    const cls = names.get(t.id)
    const pks = pkCols(t)
    const composite = pks.length > 1
    const idType = composite ? cls + 'Id' : pks.length ? javaType(pks[0].type) : 'Long'
    const imports = new Set(['jakarta.persistence.*'])
    const enums = []
    const members = [] // { anno: [], type, name }
    const use = (type) => { if (IMPORT[type]) imports.add(IMPORT[type]) }
    const own = rels.filter((r) => r.t === t)
    const readOnly = (r) => r.cols.some((c) => c.pk)
    const ownedByRel = new Set(own.filter((r) => !readOnly(r)).flatMap((r) => r.cols.map((c) => c.id)))
    const used = new Set()
    const uniq = (n) => { let x = n; for (let i = 2; used.has(x); i++) x = n + i; used.add(x); return x }

    if (!pks.length) members.push({ comment: '// A tabela não tem PK no RFC: marque uma para o JPA funcionar.', anno: ['@Id', '@GeneratedValue(strategy = GenerationType.IDENTITY)'], type: 'Long', name: uniq('id') })
    else if (composite) members.push({ anno: ['@EmbeddedId'], type: idType, name: uniq('id') })
    else {
      const c = pks[0]
      const anno = ['@Id']
      if (c.ai || /SERIAL/i.test(c.type)) anno.push('@GeneratedValue(strategy = GenerationType.IDENTITY)')
      else if (javaType(c.type) === 'UUID' && /gen_random_uuid|uuid_generate/i.test(c.def)) anno.push('@GeneratedValue(strategy = GenerationType.UUID)')
      anno.push(columnAnno(c, { imports }))
      use(javaType(c.type))
      members.push({ anno, type: javaType(c.type), name: uniq(field(c.name)) })
    }

    for (const c of t.cols) {
      if (c.pk || ownedByRel.has(c.id)) continue
      let type = javaType(c.type)
      const anno = []
      let comment = c.note ? '// ' + c.note.replace(/\n/g, ' ') : undefined
      if (c.values?.length) {
        // valores permitidos: enum Java quando todos os valores servem de nome de constante; senão, String com o aviso
        if (type === 'String' && c.values.every((v) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(v) && !JAVA_KW.has(v))) {
          let en = cls + pascal(c.name)
          for (let i = 2; [...names.values()].includes(en) || enums.some((e) => e.name === en); i++) en = cls + pascal(c.name) + i
          enums.push({ name: en, values: c.values, check: valuesCheckName(t, c) })
          type = en
          anno.push('@Enumerated(EnumType.STRING)')
        } else {
          comment = `// Valores permitidos (CHECK ${valuesCheckName(t, c)}): ${c.values.join(', ')}`
        }
      }
      use(type)
      if (/^JSONB?$/i.test(c.type)) {
        imports.add('org.hibernate.annotations.JdbcTypeCode')
        imports.add('org.hibernate.type.SqlTypes')
        anno.push('@JdbcTypeCode(SqlTypes.JSON)')
      }
      anno.push(columnAnno(c, { imports }))
      members.push({ anno, type, name: uniq(field(c.name)), comment })
    }

    for (const r of own) {
      const target = names.get(r.r.id)
      const ro = readOnly(r)
      const base = r.cols.length === 1 ? r.c.name.replace(/_id$/i, '') || singular(r.r.name) : singular(r.r.name)
      const kind = r.one ? 'OneToOne' : 'ManyToOne'
      const join = (c, rc) => `@JoinColumn(name = ${str(dbName(c.name))}, referencedColumnName = ${str(dbName(rc.name))}${ro ? ', insertable = false, updatable = false' : r.required ? ', nullable = false' : ''})`
      const anno = [`@${kind}(fetch = FetchType.LAZY${r.required ? ', optional = false' : ''})`]
      if (r.cols.length === 1) anno.push(join(r.c, r.rc))
      else anno.push('@JoinColumns({\n' + r.cols.map((c, i) => '        ' + join(c, r.rcs[i])).join(',\n') + '\n    })')
      members.push({ anno, type: target, name: uniq(field(base)), comment: ro ? '// Só leitura: as colunas desta FK fazem parte da chave primária e são gravadas pelo id.' : undefined })
    }

    // @Table com UNIQUE e índices
    const tableArgs = [`name = ${str(dbName(t.name))}`]
    const uqs = (t.keys || []).filter((k) => k.kind === 'uq')
    const idxs = (t.keys || []).filter((k) => k.kind === 'idx')
    const colNames = (k) => k.cols.map((x) => findCol(t, x.c)).filter(Boolean)
    if (uqs.length) tableArgs.push('uniqueConstraints = {\n' + uqs.map((k) => `        @UniqueConstraint(name = ${str(keyName(t, k))}, columnNames = {${colNames(k).map((c) => str(c.name)).join(', ')}})`).join(',\n') + '\n    }')
    if (idxs.length) tableArgs.push('indexes = {\n' + idxs.map((k) => `        @Index(name = ${str(keyName(t, k))}, columnList = ${str(k.cols.map((x) => (findCol(t, x.c)?.name || '') + (x.desc ? ' DESC' : '')).join(', '))})`).join(',\n') + '\n    }')

    if (lombok) imports.add('lombok.Getter').add('lombok.Setter').add('lombok.NoArgsConstructor')
    const body = members.map((m) => [m.comment && '    ' + m.comment, ...m.anno.map((a) => '    ' + a), `    private ${m.type} ${m.name};`].filter(Boolean).join('\n')).join('\n\n')
    const accessors = lombok ? '' : '\n' + members.map((m) => accessorsFor(m.type, m.name)).join('\n')
    files.push({
      path: `${dir}/domain/${cls}.java`,
      text: `package ${pkg}.domain;\n\n${[...imports].sort().map((i) => `import ${i};`).join('\n')}\n\n${(t.checks || []).map((k) => `// Regra garantida pelo banco (migração): CHECK ${checkName(t, k)}: ${k.expr.replace(/\n/g, ' ')}\n`).join('')}@Entity\n@Table(${tableArgs.length > 1 ? '\n    ' + tableArgs.join(',\n    ') + '\n' : tableArgs[0]})\n${lombok ? '@Getter\n@Setter\n@NoArgsConstructor\n' : ''}public class ${cls} {\n\n${body}\n${accessors}}\n`,
    })

    for (const e of enums) {
      files.push({
        path: `${dir}/domain/${e.name}.java`,
        text: `package ${pkg}.domain;\n\n/** Valores permitidos (no banco: CHECK ${e.check}). */\npublic enum ${e.name} {\n${e.values.map((v) => '    ' + v).join(',\n')}\n}\n`,
      })
    }

    if (composite) {
      const idImports = new Set(['jakarta.persistence.Column', 'jakarta.persistence.Embeddable', 'java.io.Serializable', 'java.util.Objects'])
      const fields = pks.map((c) => ({ c, type: javaType(c.type), name: field(c.name) }))
      fields.forEach((f) => IMPORT[f.type] && idImports.add(IMPORT[f.type]))
      if (lombok) idImports.add('lombok.Getter').add('lombok.Setter').add('lombok.NoArgsConstructor')
      const fbody = fields.map((f) => `    ${columnAnno(f.c, { inId: true, imports: idImports })}\n    private ${f.type} ${f.name};`).join('\n\n')
      const ctor = `    public ${idType}(${fields.map((f) => `${f.type} ${f.name}`).join(', ')}) {\n${fields.map((f) => `        this.${f.name} = ${f.name};`).join('\n')}\n    }\n`
      files.push({
        path: `${dir}/domain/${idType}.java`,
        text: `package ${pkg}.domain;\n\n${[...idImports].sort().map((i) => `import ${i};`).join('\n')}\n\n/** Chave primária composta de ${t.name}. */\n@Embeddable\n${lombok ? '@Getter\n@Setter\n@NoArgsConstructor\n' : ''}public class ${idType} implements Serializable {\n\n${fbody}\n\n${lombok ? '' : `    public ${idType}() {\n    }\n\n`}${ctor}${lombok ? '' : '\n' + fields.map((f) => accessorsFor(f.type, f.name)).join('\n')}
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof ${idType} other)) return false;
        return ${fields.map((f) => `Objects.equals(${f.name}, other.${f.name})`).join('\n            && ')};
    }

    @Override
    public int hashCode() {
        return Objects.hash(${fields.map((f) => f.name).join(', ')});
    }
}
`,
      })
    }

    const repoImports = new Set([`${pkg}.domain.${cls}`, 'org.springframework.data.jpa.repository.JpaRepository'])
    if (composite) repoImports.add(`${pkg}.domain.${idType}`)
    else if (IMPORT[idType]) repoImports.add(IMPORT[idType])
    files.push({
      path: `${dir}/repository/${cls}Repository.java`,
      text: `package ${pkg}.repository;\n\n${[...repoImports].sort().map((i) => `import ${i};`).join('\n')}\n\npublic interface ${cls}Repository extends JpaRepository<${cls}, ${idType}> {\n}\n`,
    })
  }
  return files
}

function accessorsFor(type, name) {
  const P = name[0].toUpperCase() + name.slice(1)
  return `    public ${type} get${P}() {\n        return ${name};\n    }\n\n    public void set${P}(${type} ${name}) {\n        this.${name} = ${name};\n    }\n`
}

export const SPRING_README = (pkg) => `Gerado pelo RFC Studio — ponto de partida, não um modelo fechado.

Dependências (pom.xml):
  spring-boot-starter-data-jpa
  flyway-core e flyway-database-postgresql (ou o módulo do seu banco)
  o driver do banco (ex.: org.postgresql:postgresql)

application.properties sugerido:
  spring.jpa.hibernate.ddl-auto=validate
  spring.jpa.open-in-view=false

O que foi gerado:
  src/main/resources/db/migration/V1__init.sql  → a migração Flyway com o SQL do RFC
  src/main/java/${pkg.replace(/\./g, '/')}/domain/       → uma @Entity por tabela (e XxxId para PK composta)
  src/main/java/${pkg.replace(/\./g, '/')}/repository/   → um JpaRepository por entidade

Decisões:
  - Relações só do lado da FK (@ManyToOne / @OneToOne, LAZY). Adicione @OneToMany se precisar.
  - FK que faz parte da chave primária vira relação só de leitura; grave pelo id.
  - Com ddl-auto=validate o Hibernate confere se as entidades batem com a migração ao subir.
`
