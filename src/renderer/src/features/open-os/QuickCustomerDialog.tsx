import { useState } from 'react'
import type { Customer, CustomerCreate } from '@shared/domain'
import type { Problem } from '@shared/ipc-contract'
import { uuidv7 } from '@shared/ids'
import { Button, Checkbox, Dialog, Notice, TextField } from '@renderer/ds'
import { fieldErrors, invoke } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { onlyDigits } from '@renderer/lib/format'

interface Props {
  open: boolean
  /** O que o atendente digitou na busca, para aproveitar. */
  initial: string
  onClose: () => void
  onCreated: (c: Customer) => void
}

/** Cadastro rápido (UC-01, 2a): só o essencial para abrir a OS, com consentimento por canal. */
export function QuickCustomerDialog({ open, initial, onClose, onCreated }: Props) {
  return open ? <QuickCustomerForm initial={initial} onClose={onClose} onCreated={onCreated} /> : null
}

function guess(initial: string) {
  const t = initial.trim()
  const d = onlyDigits(t)
  if (d.length >= 8 && d.length === t.replace(/[\s().\-/]/g, '').length) {
    if (d.length === 11 && !/^\d{2}9/.test(d)) return { document: d }
    if (d.length === 14) return { document: d }
    return { phone: t }
  }
  return { name: t }
}

function QuickCustomerForm({ initial, onClose, onCreated }: Omit<Props, 'open'>) {
  const g = guess(initial)
  const [id] = useState(() => uuidv7())
  const [kind, setKind] = useState<'individual' | 'company'>(
    g.document?.length === 14 ? 'company' : 'individual'
  )
  const [name, setName] = useState(g.name ?? '')
  const [phone, setPhone] = useState(g.phone ?? '')
  const [email, setEmail] = useState('')
  const [document, setDocument] = useState(g.document ?? '')
  const [whatsapp, setWhatsapp] = useState(false)
  const [emailConsent, setEmailConsent] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [missing, setMissing] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const m: Record<string, string> = {}
    if (!name.trim()) m.name = 'Digite o nome do cliente.'
    if (!phone.trim() && !email.trim()) m.phone = 'Informe um telefone ou um e-mail para avisar o cliente.'
    setMissing(m)
    if (Object.keys(m).length) return
    setBusy(true)
    setProblem(null)
    const body: CustomerCreate = {
      id,
      type: kind,
      name: name.trim(),
      ...(onlyDigits(document) ? { document: onlyDigits(document) } : {}),
      legal_basis: 'contract',
      consents: { whatsapp, email: emailConsent && !!email.trim() },
      contacts: [
        {
          name: name.trim(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          ...(email.trim() ? { email: email.trim() } : {}),
          is_primary: true,
          is_requester: true,
          is_approver: true
        }
      ]
    }
    const r = await invoke('customers:create', body)
    setBusy(false)
    if (!r.ok) {
      setProblem(r.problem)
      return
    }
    onCreated(r.data)
  }

  const api = fieldErrors(problem)
  const err = (field: string, ...apiFields: string[]) =>
    missing[field] ?? apiFields.map((f) => api[f]).find(Boolean)

  return (
    <Dialog
      open
      onClose={onClose}
      title="Cadastro rápido de cliente"
      description="Só o essencial para abrir a OS. O resto pode ser completado depois."
      width={520}
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button type="submit" form="quick-customer" variant="primary" disabled={busy}>
            {busy ? 'Cadastrando…' : 'Cadastrar cliente'}
          </Button>
        </>
      }
    >
      <form id="quick-customer" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {problem && !problem.errors?.length ? <Notice tone="danger">{problem.detail}</Notice> : null}
        <div role="radiogroup" aria-label="Tipo de cliente" className="flex gap-1">
          {(
            [
              ['individual', 'Pessoa física'],
              ['company', 'Empresa']
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={kind === v}
              onClick={() => setKind(v)}
              className={cx(
                'h-8 cursor-pointer rounded-md border px-3 text-[13px]',
                kind === v ? 'border-primary bg-primary-soft font-medium text-primary' : 'border-line-strong'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <TextField
          label={kind === 'company' ? 'Razão social ou nome fantasia' : 'Nome completo'}
          autoFocus={!g.name}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={err('name', 'name')}
          maxLength={200}
        />
        <div className="grid grid-cols-2 gap-4">
          <TextField
            label="Telefone (WhatsApp)"
            type="tel"
            placeholder="(11) 90000-0000"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={err('phone', 'contacts[0].phone', 'contacts.0.phone')}
            maxLength={30}
          />
          <TextField
            label={kind === 'company' ? 'CNPJ' : 'CPF'}
            optional
            inputMode="numeric"
            value={document}
            onChange={(e) => setDocument(e.target.value)}
            error={err('document', 'document')}
            maxLength={20}
          />
        </div>
        <TextField
          label="E-mail"
          optional
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={err('email', 'contacts[0].email', 'contacts.0.email')}
          maxLength={254}
        />
        <fieldset className="flex flex-col">
          <legend className="mb-1 text-label text-ink-muted">O cliente aceita receber avisos da OS</legend>
          <Checkbox label="Por WhatsApp" checked={whatsapp} onChange={(e) => setWhatsapp(e.target.checked)} />
          <Checkbox
            label="Por e-mail"
            checked={emailConsent && !!email.trim()}
            disabled={!email.trim()}
            onChange={(e) => setEmailConsent(e.target.checked)}
            description={email.trim() ? undefined : 'Preencha o e-mail para marcar.'}
          />
        </fieldset>
      </form>
    </Dialog>
  )
}
