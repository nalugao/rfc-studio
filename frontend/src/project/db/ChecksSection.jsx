import { useState } from 'react'
import { checkName } from '../../lib/schema.js'
import { nid } from '../../lib/ids.js'

/** Regras CHECK da tabela: condições entre colunas, como "name IS NOT NULL OR description IS NOT NULL". */
export function ChecksSection({ t, upd, toast, undoAction }) {
  const [draft, setDraft] = useState(null) // { id?, name, expr }
  const checks = t.checks || []

  function save() {
    const expr = draft.expr.trim()
    if (!expr) return toast('Escreva a condição')
    if (/;/.test(expr)) return toast('A condição não pode ter ponto e vírgula')
    upd((tb) => {
      tb.checks = tb.checks || []
      const k = { id: draft.id || nid('k'), name: draft.name.trim(), expr }
      const i = tb.checks.findIndex((x) => x.id === k.id)
      if (i >= 0) tb.checks[i] = k
      else tb.checks.push(k)
    })
    setDraft(null)
  }

  return (
    <div className="keys">
      <h3>Regras (CHECK)</h3>
      <p className="small">Condições que toda linha precisa cumprir. Para limitar uma coluna a uma lista de valores, use <i>Valores permitidos</i> na própria coluna, abaixo.</p>
      {checks.length > 0 && (
        <div className="klist">
          {checks.map((k) => (
            <div className="krow ck" key={k.id}>
              <div>
                <div className="ckhead"><span className="kkind kk-ck">CHECK</span><span className="kname">{checkName(t, k)}</span></div>
                <code className="ckexpr">{k.expr}</code>
              </div>
              <span className="row">
                <button className="ic" onClick={() => setDraft({ ...k })} aria-label={`Editar ${checkName(t, k)}`}>✎</button>
                <button className="ic" onClick={() => { upd((tb) => (tb.checks = tb.checks.filter((x) => x.id !== k.id))); toast('Regra removida', undoAction) }} aria-label={`Remover ${checkName(t, k)}`}>×</button>
              </span>
            </div>
          ))}
        </div>
      )}
      {draft ? (
        <div className="ked">
          <b>{draft.id ? 'Editar regra' : 'Nova regra'}</b>
          <label className="fld">
            <span>Condição (SQL)</span>
            <textarea className="mono" rows={2} value={draft.expr} onChange={(e) => setDraft((d) => ({ ...d, expr: e.target.value }))} placeholder="name IS NOT NULL OR description IS NOT NULL" spellCheck={false} />
          </label>
          <label className="fld">
            <span>Nome (vazio = automático)</span>
            <input className="mono" value={draft.name} placeholder={draft.id ? checkName(t, draft) : `ck_${t.name}_${checks.length + 1}`} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value.trim() }))} spellCheck={false} />
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn sm" onClick={() => setDraft(null)}>Cancelar</button>
            <button className="btn pri sm" onClick={save}>{draft.id ? 'Salvar' : 'Adicionar'}</button>
          </div>
        </div>
      ) : (
        <button className="btn sm mt" onClick={() => setDraft({ name: '', expr: '' })}>+ Regra CHECK</button>
      )}
    </div>
  )
}

/** Campo "valores permitidos": texto separado por vírgula, que só vira lista ao sair do campo. */
export function ValuesInput({ values, onChange }) {
  const [text, setText] = useState(null)
  const commit = () => {
    if (text === null) return
    onChange([...new Set(text.split(',').map((v) => v.trim()).filter(Boolean))])
    setText(null)
  }
  return (
    <input
      value={text ?? values.join(', ')}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      placeholder="Valores permitidos (ex.: ATIVO, INATIVO)"
      aria-label="Valores permitidos, separados por vírgula"
      title="Gera CHECK (coluna IN (...)). Separe por vírgula."
      spellCheck={false}
      className="mono"
    />
  )
}
