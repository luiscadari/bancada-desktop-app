import { useRef, useState } from 'react'
import { Navigate, useBlocker, useNavigate, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, X } from 'lucide-react'
import type { Problem } from '@shared/ipc-contract'
import { uuidv7 } from '@shared/ids'
import { Button, Checkbox, Dialog, Notice, TextField } from '@renderer/ds'
import { rolesIn, useActiveSession } from '@renderer/app/session'
import { fieldErrors, invoke } from '@renderer/lib/bridge'
import { useHotkey } from '@renderer/lib/hotkeys'
import { useBranch } from '@renderer/features/shell/branch'
import { CustomerFields } from './CustomerFields'
import { canEditCustomers } from './customers'
import { refreshCustomer } from './data'
import {
  contactForm,
  customerForm,
  guessFromSearch,
  newCustomerInput,
  validateNewCustomer,
  type Errors,
  type NewContact
} from './forms'

/** Campo do formulário → chave do erro do contato (validateContact usa os mesmos nomes). */
const CONTACT_FIELD: Record<string, string> = { isApprover: 'limit' }

const newContact = (over: Partial<NewContact> = {}): NewContact => ({
  ...contactForm(),
  id: uuidv7(),
  ...over
})

/** Cadastro completo de cliente (RF-01, RN-34). O cadastro rápido do Abrir OS continua lá. */
export function NewCustomerPage() {
  const session = useActiveSession()
  const { branch } = useBranch()
  if (!canEditCustomers(rolesIn(session, branch.id))) return <Navigate to="/clientes" replace />
  return <NewCustomerForm />
}

function NewCustomerForm() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const [initial] = useState(() => guessFromSearch(params.get('q') ?? ''))
  const [id] = useState(() => uuidv7())
  const [form, setForm] = useState(() => ({
    ...customerForm(),
    name: initial.name ?? '',
    document: initial.document ?? ''
  }))
  const [contacts, setContacts] = useState<NewContact[]>(() => [
    newContact({ isPrimary: true, isRequester: true, isApprover: true, phone: initial.phone ?? '' })
  ])
  const [errors, setErrors] = useState<Errors>({})
  const [problem, setProblem] = useState<Problem | null>(null)
  const [busy, setBusy] = useState(false)
  // Ref, não estado: o navigate depois de salvar roda antes do próximo render.
  const saved = useRef(false)
  const company = form.type === 'company'

  const dirty =
    form.name.trim() !== '' || contacts.some((c) => c.name.trim() || c.phone.trim() || c.email.trim())
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !saved.current && dirty && !busy && currentLocation.pathname !== nextLocation.pathname
  )

  /** Tira o erro dos campos que a pessoa acabou de mexer (os outros continuam à vista). */
  const clearErrors = (fields: string[]) =>
    setErrors((e) => {
      if (!fields.some((f) => f in e)) return e
      const next = { ...e }
      for (const f of fields) delete next[f]
      return next
    })

  const setField = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }))
    // Pessoa física: o nome do cliente também é o do contato principal em branco.
    clearErrors([...Object.keys(patch), ...(patch.name !== undefined ? ['contacts.0.name'] : [])])
  }

  const setContact = (i: number, patch: Partial<NewContact>) => {
    clearErrors([...Object.keys(patch).map((k) => `contacts.${i}.${CONTACT_FIELD[k] ?? k}`), 'contacts'])
    setContacts((cs) =>
      cs.map((c, j) => {
        if (j === i) return { ...c, ...patch }
        // Só um principal: marcar um desmarca os outros.
        return patch.isPrimary ? { ...c, isPrimary: false } : c
      })
    )
  }

  // Pessoa física: o contato principal costuma ser o próprio cliente.
  const contactNameFallback = (c: NewContact, i: number) =>
    !company && i === 0 && !c.name.trim() ? { ...c, name: form.name } : c

  async function submit(e?: React.FormEvent) {
    e?.preventDefault()
    if (busy) return
    const filled = contacts.map(contactNameFallback)
    const v = validateNewCustomer(form, filled)
    // Sem nome do cliente, o aviso fica no campo dele, não repetido no contato "O próprio cliente".
    if (!company && !contacts[0]?.name.trim()) delete v['contacts.0.name']
    setErrors(v)
    if (Object.keys(v).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setBusy(true)
    setProblem(null)
    const r = await invoke('customers:create', newCustomerInput(id, form, filled))
    setBusy(false)
    if (!r.ok) {
      setProblem(r.problem)
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.focus()
      )
      return
    }
    saved.current = true
    refreshCustomer(qc, r.data.id)
    navigate(`/clientes/${r.data.id}${company ? '?aba=setores' : ''}`, { replace: true })
  }

  useHotkey('Ctrl Enter', () => void submit())

  const api = fieldErrors(problem)
  const err = (field: string) => errors[field] ?? api[field]

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-6 pt-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/clientes')} className="-ml-2.5">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden /> Voltar para Clientes
        </Button>
      </div>
      <form
        onSubmit={submit}
        noValidate
        className="min-h-0 flex-1 overflow-y-auto px-6 pt-3 pb-8"
        aria-labelledby="novo-titulo"
      >
        <div className="max-w-[720px]">
          <h1 id="novo-titulo" className="text-title">
            Novo cliente
          </h1>
          <p className="text-ink-muted">
            {company
              ? 'Depois de salvar, cadastre os setores da empresa na ficha.'
              : 'Os equipamentos podem ser cadastrados na ficha ou na abertura da OS.'}
          </p>

          {problem ? (
            <Notice tone="danger" className="mt-4">
              {problem.detail}
            </Notice>
          ) : null}

          <section className="mt-6" aria-labelledby="novo-dados">
            <h2 id="novo-dados" className="mb-3 text-heading">
              Dados
            </h2>
            <CustomerFields
              form={form}
              errors={{ name: err('name'), document: err('document'), notes: err('notes') }}
              onChange={setField}
              autoFocus={!initial.name}
            />
          </section>

          <section className="mt-8" aria-labelledby="novo-contatos">
            <h2 id="novo-contatos" className="text-heading">
              Contatos
            </h2>
            <p className="mb-3 text-ink-muted">
              {company
                ? 'Quem leva o equipamento (solicitante) e quem aprova orçamentos pela empresa.'
                : 'O contato principal recebe os avisos da OS.'}
            </p>
            {errors.contacts ? (
              <Notice tone="danger" className="mb-3">
                {errors.contacts}
              </Notice>
            ) : null}
            <ol className="flex flex-col gap-3">
              {contacts.map((c, i) => (
                <li
                  key={c.id}
                  role="group"
                  aria-labelledby={`contato-${c.id}`}
                  className="rounded-lg border border-line bg-surface-raised p-4"
                >
                  <div className="mb-3 flex items-center gap-2">
                    <h3 id={`contato-${c.id}`} className="flex-1 font-semibold">
                      {c.name.trim() || (i === 0 ? 'Contato principal' : `Contato ${i + 1}`)}
                    </h3>
                    {contacts.length > 1 ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setContacts((cs) => cs.filter((x) => x.id !== c.id))}
                        aria-label={`Remover ${c.name.trim() || `contato ${i + 1}`}`}
                      >
                        <X size={16} strokeWidth={1.75} aria-hidden /> Remover
                      </Button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <TextField
                      label="Nome"
                      placeholder={!company && i === 0 ? 'O próprio cliente' : undefined}
                      value={c.name}
                      onChange={(e) => setContact(i, { name: e.target.value })}
                      error={err(`contacts.${i}.name`)}
                      maxLength={120}
                    />
                    <TextField
                      label="Telefone (WhatsApp)"
                      optional
                      type="tel"
                      placeholder="(11) 90000-0000"
                      value={c.phone}
                      onChange={(e) => setContact(i, { phone: e.target.value })}
                      error={err(`contacts.${i}.phone`)}
                      maxLength={30}
                    />
                    <TextField
                      label="E-mail"
                      optional
                      type="email"
                      value={c.email}
                      onChange={(e) => setContact(i, { email: e.target.value })}
                      error={err(`contacts.${i}.email`)}
                      maxLength={254}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-end gap-x-6">
                    <Checkbox
                      label="Principal"
                      checked={c.isPrimary}
                      onChange={(e) => setContact(i, { isPrimary: e.target.checked })}
                    />
                    <Checkbox
                      label="Solicitante"
                      checked={c.isRequester}
                      onChange={(e) => setContact(i, { isRequester: e.target.checked })}
                    />
                    <Checkbox
                      label="Aprova orçamentos"
                      checked={c.isApprover}
                      onChange={(e) => setContact(i, { isApprover: e.target.checked })}
                    />
                    {c.isApprover && company ? (
                      <TextField
                        label="Aprova até (R$)"
                        optional
                        inputMode="decimal"
                        placeholder="Sem limite"
                        value={c.limit}
                        onChange={(e) => setContact(i, { limit: e.target.value })}
                        error={err(`contacts.${i}.limit`)}
                        fieldClassName="w-44"
                      />
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
            <Button className="mt-3" onClick={() => setContacts((cs) => [...cs, newContact()])}>
              <Plus size={16} strokeWidth={1.75} aria-hidden /> Adicionar contato
            </Button>
          </section>

          <div className="mt-8 flex items-center gap-3 border-t border-line pt-4">
            <Button type="submit" variant="primary" shortcut="Ctrl Enter" disabled={busy}>
              {busy ? 'Cadastrando…' : 'Cadastrar cliente'}
            </Button>
            <Button variant="ghost" onClick={() => navigate('/clientes')} disabled={busy}>
              Cancelar
            </Button>
          </div>
        </div>
      </form>

      <Dialog
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Descartar o cadastro?"
        width={420}
        footer={
          <>
            <Button onClick={() => blocker.reset?.()}>Continuar cadastrando</Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Descartar
            </Button>
          </>
        }
      >
        <p>O que foi digitado neste cliente vai se perder.</p>
      </Dialog>
    </div>
  )
}
