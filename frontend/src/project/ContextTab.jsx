import { nid } from '../lib/ids.js'
import { STACKS, STATUSES } from '../lib/model.js'
import { AutoTextarea, Field, ItemButtons, TextInput } from '../components/fields.jsx'
import { byId, moveUp, removeById } from './listOps.js'

export function ContextTab({ content, edit, toast, undoAction }) {
  const r = content.rfc
  const set = (key, v) => edit((c) => (c.rfc[key] = v), 'rfc.' + key)
  const setItem = (list, id, key, v) => edit((c) => (byId(c.rfc[list], id)[key] = v), `${list}.${id}.${key}`)
  const add = (list, item) => edit((c) => c.rfc[list].push(item))
  const remove = (list, id) => {
    edit((c) => removeById(c.rfc[list], id))
    toast('Item removido', undoAction)
  }

  return (
    <div className="vwrap narrow">
      <div className="vhead">
        <div>
          <h2>Contexto</h2>
          <p>O porquê antes do como: qual problema existe, o que o serviço precisa garantir e a ideia geral da solução.</p>
        </div>
      </div>

      <section className="card">
        <h3>Cabeçalho</h3>
        <div className="g4">
          <Field label="Time"><TextInput value={r.team} onChange={(v) => set('team', v)} placeholder="Ex.: Time de reservas" /></Field>
          <Field label="Data"><input type="date" value={r.date} onChange={(e) => set('date', e.target.value)} /></Field>
          <Field label="Versão"><TextInput value={r.version} onChange={(v) => set('version', v)} /></Field>
          <Field label="Status">
            <select value={r.status} onChange={(e) => set('status', e.target.value)}>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Stack" hint="Opcional. Define o código que a aba Banco de dados oferece para exportar.">
            <select value={STACKS.includes(r.stack) || !r.stack ? r.stack : 'Outra'} onChange={(e) => set('stack', e.target.value)}>
              <option value="">Ainda não definida</option>
              {STACKS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
        </div>
      </section>

      <section className="card">
        <h3>Entendendo o problema</h3>
        <p className="hint2">Quem usa o sistema, o que ele faz, quem chama e de onde vêm os dados.</p>
        <AutoTextarea value={r.problem} onChange={(v) => set('problem', v)} minRows={5} aria-label="Problema" />
      </section>

      <section className="card">
        <h3>Garantias</h3>
        <p className="hint2">O que o serviço não pode deixar de cumprir — e o que acontece no mundo real se falhar.</p>
        {r.guarantees.map((g, i) => (
          <div className="li" key={g.id}>
            <div className="lihead">
              <TextInput value={g.title} onChange={(v) => setItem('guarantees', g.id, 'title', v)} placeholder="Nome da garantia (ex.: Sem reserva sobreposta)" aria-label="Nome da garantia" />
              <ItemButtons index={i} label="garantia" onUp={() => edit((c) => moveUp(c.rfc.guarantees, g.id))} onRemove={() => remove('guarantees', g.id)} />
            </div>
            <AutoTextarea value={g.desc} onChange={(v) => setItem('guarantees', g.id, 'desc', v)} minRows={2} placeholder="O que precisa valer sempre" aria-label="Descrição da garantia" />
            <Field label="Se falhar…"><TextInput value={g.fail} onChange={(v) => setItem('guarantees', g.id, 'fail', v)} placeholder="Consequência concreta" /></Field>
          </div>
        ))}
        <button className="btn sm" onClick={() => add('guarantees', { id: nid('g'), title: '', desc: '', fail: '' })}>+ Garantia</button>
      </section>

      <section className="card">
        <h3>Fora do escopo</h3>
        <p className="hint2">O que esta entrega não vai fazer. Um item por linha.</p>
        <AutoTextarea value={r.outScope} onChange={(v) => set('outScope', v)} placeholder="Ex.: reservas recorrentes" aria-label="Fora do escopo" />
      </section>

      <section className="card">
        <h3>Explicando a solução de forma macro</h3>
        <p className="hint2">Entidades, integrações externas, transações, travas — a ideia antes dos detalhes.</p>
        <AutoTextarea value={r.solution} onChange={(v) => set('solution', v)} minRows={6} aria-label="Solução macro" />
      </section>

      <section className="card">
        <h3>Alternativas descartadas</h3>
        <p className="hint2">O que você considerou e por que não seguiu. Evita refazer a mesma discussão depois.</p>
        {r.alternatives.map((a, i) => (
          <div className="li" key={a.id}>
            <div className="lihead">
              <TextInput value={a.alt} onChange={(v) => setItem('alternatives', a.id, 'alt', v)} placeholder="Alternativa" aria-label="Alternativa" />
              <ItemButtons index={i} label="alternativa" onUp={() => edit((c) => moveUp(c.rfc.alternatives, a.id))} onRemove={() => remove('alternatives', a.id)} />
            </div>
            <AutoTextarea value={a.why} onChange={(v) => setItem('alternatives', a.id, 'why', v)} minRows={2} placeholder="Por que foi descartada" aria-label="Motivo" />
          </div>
        ))}
        <button className="btn sm" onClick={() => add('alternatives', { id: nid('a'), alt: '', why: '' })}>+ Alternativa</button>
      </section>

      <section className="card">
        <h3>Principal desafio</h3>
        <p className="hint2">O ponto mais difícil do desenho — costuma ser concorrência, consistência ou integração.</p>
        <Field label="Qual é"><AutoTextarea value={r.challenge.what} onChange={(v) => edit((c) => (c.rfc.challenge.what = v), 'ch.what')} minRows={2} /></Field>
        <Field label="Por que é difícil" className="mt"><AutoTextarea value={r.challenge.why} onChange={(v) => edit((c) => (c.rfc.challenge.why = v), 'ch.why')} /></Field>
        <Field label="Como o desenho resolve" className="mt"><AutoTextarea value={r.challenge.how} onChange={(v) => edit((c) => (c.rfc.challenge.how = v), 'ch.how')} /></Field>
      </section>
    </div>
  )
}
