import { useRef, useState } from 'react'
import type { Contact, CostCenter, Customer, Equipment, EquipmentType } from '@shared/domain'
import { uuidv7 } from '@shared/ids'
import { Button, Checkbox, Dialog, Notice, SelectField, TextArea, TextField } from '@renderer/ds'
import { invoke } from '@renderer/lib/bridge'
import { CustomFieldInput } from '@renderer/features/open-os/EquipmentStep'
import { CustomerFields } from './CustomerFields'
import { FormDialog } from './FormDialog'
import {
  attrValues,
  buildAttributes,
  contactForm,
  contactInput,
  contactPatch,
  costCenterPatch,
  customerForm,
  customerPatch,
  equipmentForm,
  equipmentPatch,
  validateContact,
  validateCustomer,
  type AttrValues,
  type Errors
} from './forms'

/** Junta o erro do app com o da API (que vem pelo nome do campo na API). */
const pick = (errors: Errors, api: Record<string, string>, field: string, ...apiFields: string[]) =>
  errors[field] ?? [field, ...apiFields].map((f) => api[f]).find(Boolean)

// ── Dados do cliente ───────────────────────────────────────────────────────

export function CustomerDataDialog({
  customer,
  onClose,
  onSaved
}: {
  customer: Customer
  onClose: () => void
  onSaved: (c: Customer) => void
}) {
  const [form, setForm] = useState(() => customerForm(customer))
  return (
    <FormDialog
      title="Editar dados do cliente"
      submitLabel="Salvar dados"
      width={560}
      onClose={onClose}
      validate={() => validateCustomer(form)}
      save={() => {
        const patch = customerPatch(customer, form)
        return patch ? invoke('customers:update', { id: customer.id, patch }) : null
      }}
      onSaved={onSaved}
    >
      {(errors, api) => (
        <CustomerFields
          form={form}
          errors={{
            name: pick(errors, api, 'name'),
            document: pick(errors, api, 'document'),
            notes: pick(errors, api, 'notes')
          }}
          onChange={(p) => setForm((f) => ({ ...f, ...p }))}
          autoFocus
        />
      )}
    </FormDialog>
  )
}

// ── Contato ────────────────────────────────────────────────────────────────

export function ContactDialog({
  customer,
  contact,
  onClose,
  onSaved
}: {
  customer: Customer
  /** Ausente = novo contato. */
  contact?: Contact
  onClose: () => void
  onSaved: () => void
}) {
  const [id] = useState(() => contact?.id ?? uuidv7())
  const [form, setForm] = useState(() => contactForm(contact))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const removeRef = useRef<HTMLButtonElement>(null)
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }))
  const company = customer.type === 'company'

  async function remove() {
    if (!contact || deleting) return
    setDeleting(true)
    const r = await invoke('contacts:delete', { customerId: customer.id, contactId: contact.id })
    setDeleting(false)
    if (r.ok) onSaved()
    else setDeleteError(r.problem.detail)
  }

  return (
    <FormDialog
      title={contact ? `Editar contato ${contact.name}` : 'Novo contato'}
      description={company ? 'Quem leva o equipamento e quem aprova orçamentos pela empresa.' : undefined}
      submitLabel={contact ? 'Salvar contato' : 'Adicionar contato'}
      onClose={onClose}
      validate={() => validateContact(form)}
      save={() => {
        if (!contact)
          return invoke('contacts:create', { customerId: customer.id, contact: contactInput(form, id) })
        const patch = contactPatch(contact, form)
        return patch
          ? invoke('contacts:update', { customerId: customer.id, contactId: contact.id, patch })
          : null
      }}
      onSaved={onSaved}
      extra={
        contact && !contact.is_primary ? (
          confirmDelete ? (
            <span className="flex items-center gap-2">
              <span className="whitespace-nowrap">Remover mesmo?</span>
              <Button size="sm" variant="danger" autoFocus disabled={deleting} onClick={() => void remove()}>
                {deleting ? 'Removendo…' : 'Remover'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={deleting}
                onClick={() => {
                  setConfirmDelete(false)
                  requestAnimationFrame(() => removeRef.current?.focus())
                }}
              >
                Não
              </Button>
            </span>
          ) : (
            <Button ref={removeRef} variant="ghost" onClick={() => setConfirmDelete(true)}>
              Remover contato
            </Button>
          )
        ) : null
      }
    >
      {(errors, api) => (
        <>
          {deleteError ? <Notice tone="danger">{deleteError}</Notice> : null}
          <TextField
            label="Nome"
            autoFocus
            value={form.name}
            onChange={(e) => set({ name: e.target.value })}
            error={pick(errors, api, 'name')}
            maxLength={120}
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="Telefone (WhatsApp)"
              optional
              type="tel"
              placeholder="(11) 90000-0000"
              value={form.phone}
              onChange={(e) => set({ phone: e.target.value })}
              error={pick(errors, api, 'phone')}
              maxLength={30}
            />
            <TextField
              label="E-mail"
              optional
              type="email"
              value={form.email}
              onChange={(e) => set({ email: e.target.value })}
              error={pick(errors, api, 'email')}
              maxLength={254}
            />
          </div>
          <fieldset className="flex flex-col">
            <legend className="mb-1 text-label text-ink-muted">Papel do contato</legend>
            <Checkbox
              label="Contato principal"
              description="Recebe os avisos da OS. Só um por cliente."
              checked={form.isPrimary}
              onChange={(e) => set({ isPrimary: e.target.checked })}
            />
            <Checkbox
              label="Solicitante"
              description="Pode deixar e retirar equipamentos."
              checked={form.isRequester}
              onChange={(e) => set({ isRequester: e.target.checked })}
            />
            <Checkbox
              label="Aprova orçamentos"
              checked={form.isApprover}
              onChange={(e) => set({ isApprover: e.target.checked })}
            />
          </fieldset>
          {form.isApprover ? (
            <TextField
              label="Aprova até (R$)"
              optional
              inputMode="decimal"
              placeholder="Sem limite"
              hint="Em branco: aprova qualquer valor."
              value={form.limit}
              onChange={(e) => set({ limit: e.target.value })}
              error={pick(errors, api, 'limit', 'approval_limit_cents')}
              fieldClassName="max-w-60"
            />
          ) : null}
        </>
      )}
    </FormDialog>
  )
}

// ── Setor (centro de custo) ────────────────────────────────────────────────

export function CostCenterDialog({
  customer,
  costCenter,
  onClose,
  onSaved
}: {
  customer: Customer
  costCenter?: CostCenter
  onClose: () => void
  onSaved: () => void
}) {
  const [id] = useState(() => costCenter?.id ?? uuidv7())
  const [name, setName] = useState(costCenter?.name ?? '')
  const [code, setCode] = useState(costCenter?.code ?? '')
  return (
    <FormDialog
      title={costCenter ? `Editar setor ${costCenter.name}` : 'Novo setor'}
      description="Departamento da empresa a cobrar pela OS."
      submitLabel={costCenter ? 'Salvar setor' : 'Adicionar setor'}
      width={440}
      onClose={onClose}
      validate={(): Errors => (name.trim() ? {} : { name: 'Digite o nome do setor.' })}
      save={() => {
        if (!costCenter) {
          return invoke('cost-centers:create', {
            customerId: customer.id,
            costCenter: { id, name: name.trim(), ...(code.trim() ? { code: code.trim() } : {}) }
          })
        }
        const patch = costCenterPatch(costCenter, name, code)
        return patch
          ? invoke('cost-centers:update', { customerId: customer.id, costCenterId: costCenter.id, patch })
          : null
      }}
      onSaved={onSaved}
    >
      {(errors, api) => (
        <>
          <TextField
            label="Nome"
            autoFocus
            placeholder="Financeiro"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={pick(errors, api, 'name')}
            maxLength={120}
          />
          <TextField
            label="Código"
            optional
            code
            placeholder="CC-104"
            hint="O código que a empresa usa na nota ou no pedido."
            value={code}
            onChange={(e) => setCode(e.target.value)}
            error={pick(errors, api, 'code')}
            maxLength={40}
          />
        </>
      )}
    </FormDialog>
  )
}

// ── Equipamento ────────────────────────────────────────────────────────────

export function EquipmentDialog({
  customer,
  equipment,
  types,
  onClose,
  onSaved
}: {
  customer: Customer
  equipment?: Equipment
  types: EquipmentType[]
  onClose: () => void
  onSaved: () => void
}) {
  // Na edição, o tipo atual aparece mesmo se foi desativado.
  const options = types.filter((t) => t.active || t.id === equipment?.type_id)
  const [id] = useState(() => equipment?.id ?? uuidv7())
  const [form, setForm] = useState(() => equipmentForm(equipment, options[0]?.id ?? ''))
  const type = options.find((t) => t.id === form.typeId)
  const [attrs, setAttrs] = useState<AttrValues>(() =>
    equipment && type ? attrValues(type.fields, equipment.attributes) : {}
  )
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }))

  if (!options.length) {
    return (
      <Dialog
        open
        onClose={onClose}
        title="Novo equipamento"
        width={440}
        footer={
          <Button variant="primary" onClick={onClose}>
            Entendi
          </Button>
        }
      >
        <Notice tone="info">
          A conta não tem tipos de equipamento ativos. Peça ao dono para cadastrar os tipos em Configurações.
        </Notice>
      </Dialog>
    )
  }

  return (
    <FormDialog
      title={equipment ? 'Editar equipamento' : `Novo equipamento de ${customer.name}`}
      submitLabel={equipment ? 'Salvar equipamento' : 'Adicionar equipamento'}
      width={600}
      onClose={onClose}
      validate={() => buildAttributes(type?.fields ?? [], attrs).errors}
      save={() => {
        const { attributes } = buildAttributes(type?.fields ?? [], attrs)
        if (!equipment) {
          return invoke('equipment:create', {
            id,
            customer_id: customer.id,
            type_id: form.typeId,
            ...(form.brand.trim() ? { brand: form.brand.trim() } : {}),
            ...(form.model.trim() ? { model: form.model.trim() } : {}),
            ...(form.serial.trim() ? { serial_number: form.serial.trim() } : {}),
            ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
            attributes
          })
        }
        const patch = equipmentPatch(equipment, form, attributes)
        return patch ? invoke('equipment:update', { id: equipment.id, patch }) : null
      }}
      onSaved={onSaved}
    >
      {(errors, api) => (
        <div className="grid grid-cols-2 gap-4">
          <SelectField
            label="Tipo"
            value={form.typeId}
            onChange={(e) => set({ typeId: e.target.value })}
            autoFocus
            hint={
              equipment && form.typeId !== equipment.type_id
                ? 'Os campos extras mudam com o tipo.'
                : undefined
            }
          >
            {options.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.active ? '' : ' (desativado)'}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Nº de série"
            optional
            code
            value={form.serial}
            onChange={(e) => set({ serial: e.target.value })}
            error={pick(errors, api, 'serial_number')}
            maxLength={120}
          />
          <TextField
            label="Marca"
            optional
            value={form.brand}
            onChange={(e) => set({ brand: e.target.value })}
            placeholder="Dell"
            maxLength={120}
          />
          <TextField
            label="Modelo"
            optional
            value={form.model}
            onChange={(e) => set({ model: e.target.value })}
            placeholder="Inspiron 15 3520"
            maxLength={120}
          />
          {type?.fields.map((f) => (
            <CustomFieldInput
              key={`${form.typeId}-${f.key}`}
              field={f}
              value={attrs[f.key]}
              error={errors[f.key] ?? api[`attributes.${f.key}`]}
              onChange={(v) => setAttrs((a) => ({ ...a, [f.key]: v }))}
            />
          ))}
          <TextArea
            label="Observações"
            optional
            value={form.notes}
            onChange={(e) => set({ notes: e.target.value })}
            fieldClassName="col-span-2"
            rows={2}
            maxLength={2000}
          />
        </div>
      )}
    </FormDialog>
  )
}
