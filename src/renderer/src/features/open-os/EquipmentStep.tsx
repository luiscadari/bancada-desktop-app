import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import {
  equipmentLabel,
  type CustomField,
  type Customer,
  type Equipment,
  type EquipmentType,
  type WarrantyInfo
} from '@shared/domain'
import type { Problem } from '@shared/ipc-contract'
import { uuidv7 } from '@shared/ids'
import { Button, Checkbox, Notice, SelectField, TextArea, TextField } from '@renderer/ds'
import { keys, useEquipmentTypes } from '@renderer/app/queries'
import { fieldErrors, invoke, ProblemError, problemDetail, unwrap } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { formatDate } from '@renderer/lib/format'

interface Props {
  customer: Customer
  selected: Equipment | null
  warranty: WarrantyInfo | null
  warrantyReturn: boolean | null
  /** Equipamento a pré-selecionar (vindo da busca global). */
  preselectId?: string
  timeZone: string
  errors: Record<string, string>
  onSelect: (e: Equipment | null, warranty: WarrantyInfo | null) => void
  onWarrantyReturn: (v: boolean) => void
}

/** Passo 2: escolher o equipamento do cliente ou cadastrar (UC-01, 2 e 3). */
export function EquipmentStep(p: Props) {
  const types = useEquipmentTypes()
  const qc = useQueryClient()
  const list = useQuery({
    queryKey: keys.equipment(p.customer.id),
    queryFn: async () => unwrap(await invoke('equipment:list', { customerId: p.customer.id }))
  })
  const [creating, setCreating] = useState(false)
  const typeName = (id: string) => types.data?.find((t) => t.id === id)?.name
  const items = list.data ?? []

  async function choose(e: Equipment) {
    p.onSelect(e, null)
    const w = await invoke('orders:warranty', { equipmentId: e.id, serialNumber: e.serial_number ?? null })
    if (w.ok && w.data) p.onSelect(e, w.data)
  }

  const { preselectId, selected } = p
  useEffect(() => {
    if (!preselectId || selected) return
    const e = list.data?.find((x) => x.id === preselectId)
    if (e) void choose(e)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectId, list.data])

  if (list.isError) {
    const offline = list.error instanceof ProblemError && list.error.problem.code === 'network_error'
    return (
      <Notice
        tone={offline ? 'offline' : 'danger'}
        action={
          <Button size="sm" onClick={() => list.refetch()}>
            Tentar de novo
          </Button>
        }
      >
        {offline
          ? 'Sem conexão com o servidor. Nesta versão, os equipamentos do cliente precisam de internet.'
          : problemDetail(list.error)}
      </Notice>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {list.isPending ? (
        <p className="text-ink-muted">Carregando os equipamentos de {p.customer.name}…</p>
      ) : items.length ? (
        <div
          role="radiogroup"
          aria-label={`Equipamentos de ${p.customer.name}`}
          className="overflow-hidden rounded-lg border border-line bg-surface-raised"
        >
          {items.map((e, i) => {
            const checked = p.selected?.id === e.id
            return (
              <button
                key={e.id}
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={checked || (!p.selected && i === 0) ? 0 : -1}
                onClick={() => void choose(e)}
                onKeyDown={(ev) => {
                  if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return
                  ev.preventDefault()
                  const next = items[(i + (ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]!
                  void choose(next)
                  document.getElementById(`eq-${next.id}`)?.focus()
                }}
                id={`eq-${e.id}`}
                className={cx(
                  'flex w-full cursor-pointer items-center gap-3 border-b border-line px-4 py-2.5 text-left last:border-b-0',
                  checked
                    ? 'bg-primary-soft shadow-[inset_3px_0_0_var(--primary)]'
                    : 'hover:bg-surface-sunken'
                )}
              >
                <span
                  aria-hidden
                  className={cx(
                    'size-4 flex-none rounded-full border',
                    checked
                      ? 'border-[5px] border-primary bg-surface-raised'
                      : 'border-line-strong bg-surface-raised'
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{equipmentLabel(typeName(e.type_id), e)}</span>
                  <span className="block truncate text-caption text-ink-muted">
                    {e.serial_number ? (
                      <span className="font-mono">{e.serial_number}</span>
                    ) : (
                      'Sem nº de série'
                    )}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <p className="text-ink-muted">{p.customer.name} ainda não tem equipamentos cadastrados.</p>
      )}
      {p.errors.equipment && !creating ? (
        <p className="text-caption text-danger">{p.errors.equipment}</p>
      ) : null}

      {p.warranty && p.selected ? (
        <WarrantyQuestion
          warranty={p.warranty}
          value={p.warrantyReturn}
          timeZone={p.timeZone}
          error={p.errors.warrantyReturn}
          onChange={p.onWarrantyReturn}
        />
      ) : null}

      {creating ? (
        <NewEquipmentForm
          customer={p.customer}
          types={types.data ?? []}
          onCancel={() => setCreating(false)}
          onCreated={(e) => {
            setCreating(false)
            void qc.invalidateQueries({ queryKey: keys.equipment(p.customer.id) })
            void choose(e)
          }}
        />
      ) : (
        <div>
          <Button variant={items.length ? 'secondary' : 'primary'} onClick={() => setCreating(true)}>
            <Plus size={16} strokeWidth={1.75} aria-hidden />
            Cadastrar equipamento
          </Button>
        </div>
      )}
    </div>
  )
}

function WarrantyQuestion(props: {
  warranty: WarrantyInfo
  value: boolean | null
  timeZone: string
  error?: string
  onChange: (v: boolean) => void
}) {
  return (
    <Notice tone="info">
      <p className="font-medium">
        Garantia ativa até {formatDate(props.warranty.until, props.timeZone)} pela OS{' '}
        <span className="font-mono text-code">{props.warranty.orderNumber}</span>.
      </p>
      <fieldset className="mt-2">
        <legend className="mb-1">É retorno em garantia?</legend>
        <YesNo name="warranty-return" value={props.value} onChange={props.onChange} />
        {props.error ? <p className="mt-1 text-caption text-danger">{props.error}</p> : null}
      </fieldset>
    </Notice>
  )
}

/** Par Sim / Não como radios (setas trocam, Tab sai do grupo). */
export function YesNo({
  name,
  value,
  onChange,
  invalid
}: {
  name: string
  value: boolean | null | undefined
  onChange: (v: boolean) => void
  invalid?: boolean
}) {
  return (
    <div className="inline-flex gap-1">
      {(
        [
          [true, 'Sim'],
          [false, 'Não']
        ] as const
      ).map(([v, label]) => (
        <label
          key={label}
          className={cx(
            'inline-flex h-8 cursor-pointer items-center rounded-md border px-3 text-[13px] has-focus-visible:shadow-[0_0_0_2px_var(--surface),0_0_0_4px_var(--focus-ring)]',
            value === v
              ? 'border-primary bg-primary-soft font-medium text-primary'
              : invalid
                ? 'border-danger bg-surface-raised'
                : 'border-line-strong bg-surface-raised'
          )}
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={value === v}
            onChange={() => onChange(v)}
          />
          {label}
        </label>
      ))}
    </div>
  )
}

function NewEquipmentForm({
  customer,
  types,
  onCancel,
  onCreated
}: {
  customer: Customer
  types: EquipmentType[]
  onCancel: () => void
  onCreated: (e: Equipment) => void
}) {
  const active = types.filter((t) => t.active)
  const [id] = useState(() => uuidv7())
  const [typeId, setTypeId] = useState(active[0]?.id ?? '')
  const [brand, setBrand] = useState('')
  const [model, setModel] = useState('')
  const [serial, setSerial] = useState('')
  const [attrs, setAttrs] = useState<Record<string, string | boolean>>({})
  const [problem, setProblem] = useState<Problem | null>(null)
  const [missing, setMissing] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const type = active.find((t) => t.id === typeId)

  async function save() {
    if (busy || !type) return
    const m: Record<string, string> = {}
    const attributes: Record<string, unknown> = {}
    for (const f of type.fields) {
      const raw = attrs[f.key]
      if (f.kind === 'boolean') {
        attributes[f.key] = raw === true
        continue
      }
      const s = typeof raw === 'string' ? raw.trim() : ''
      if (!s) {
        if (f.required) m[f.key] = `Preencha ${f.label.toLowerCase()}.`
        continue
      }
      if (f.kind === 'integer' || f.kind === 'number') {
        const n = Number(s.replace(',', '.'))
        if (!Number.isFinite(n) || (f.kind === 'integer' && !Number.isInteger(n))) {
          m[f.key] = f.kind === 'integer' ? 'Use um número inteiro.' : 'Use um número.'
          continue
        }
        attributes[f.key] = n
      } else attributes[f.key] = s
    }
    setMissing(m)
    if (Object.keys(m).length) return
    setBusy(true)
    setProblem(null)
    const r = await invoke('equipment:create', {
      id,
      customer_id: customer.id,
      type_id: type.id,
      ...(brand.trim() ? { brand: brand.trim() } : {}),
      ...(model.trim() ? { model: model.trim() } : {}),
      ...(serial.trim() ? { serial_number: serial.trim() } : {}),
      attributes
    })
    setBusy(false)
    if (!r.ok) {
      setProblem(r.problem)
      return
    }
    onCreated(r.data)
  }

  const api = fieldErrors(problem)
  const fieldError = (key: string) => missing[key] ?? api[`attributes.${key}`] ?? api[key]

  if (!active.length) {
    return (
      <Notice tone="danger">
        A conta não tem tipos de equipamento ativos. Peça ao dono para cadastrar os tipos (Configurações)
        antes de abrir OS.
      </Notice>
    )
  }

  return (
    <section
      aria-label="Novo equipamento"
      className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && (e.target as HTMLElement).tagName === 'INPUT') {
          e.preventDefault()
          void save()
        }
      }}
    >
      <h3 className="text-heading">Novo equipamento de {customer.name}</h3>
      {problem && !problem.errors?.length ? <Notice tone="danger">{problem.detail}</Notice> : null}
      <div className="grid grid-cols-2 gap-4">
        <SelectField label="Tipo" value={typeId} onChange={(e) => setTypeId(e.target.value)} autoFocus>
          {active.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Nº de série"
          optional
          code
          value={serial}
          onChange={(e) => setSerial(e.target.value)}
          error={api.serial_number}
          maxLength={120}
        />
        <TextField
          label="Marca"
          optional
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          placeholder="Dell"
          maxLength={120}
        />
        <TextField
          label="Modelo"
          optional
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder="Inspiron 15 3520"
          maxLength={120}
        />
        {type?.fields.map((f) => (
          <CustomFieldInput
            key={`${typeId}-${f.key}`}
            field={f}
            value={attrs[f.key]}
            error={fieldError(f.key)}
            onChange={(v) => setAttrs((a) => ({ ...a, [f.key]: v }))}
          />
        ))}
      </div>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => void save()} disabled={busy}>
          {busy ? 'Salvando…' : 'Salvar equipamento'}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
      </div>
    </section>
  )
}

function CustomFieldInput({
  field: f,
  value,
  error,
  onChange
}: {
  field: CustomField
  value: string | boolean | undefined
  error?: string
  onChange: (v: string | boolean) => void
}) {
  const text = typeof value === 'string' ? value : ''
  if (f.kind === 'boolean') {
    return (
      <Checkbox
        label={f.label}
        checked={value === true}
        onChange={(e) => onChange(e.target.checked)}
        className="self-end"
      />
    )
  }
  if (f.kind === 'select') {
    return (
      <SelectField
        label={f.label}
        optional={!f.required}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        error={error}
      >
        <option value="">Escolha…</option>
        {(f.options ?? []).map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </SelectField>
    )
  }
  if (f.kind === 'text' && f.label.length > 40) {
    return (
      <TextArea
        label={f.label}
        optional={!f.required}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        error={error}
        fieldClassName="col-span-2"
      />
    )
  }
  return (
    <TextField
      label={f.label}
      optional={!f.required}
      type={f.kind === 'date' ? 'date' : 'text'}
      inputMode={f.kind === 'integer' ? 'numeric' : f.kind === 'number' ? 'decimal' : undefined}
      value={text}
      onChange={(e) => onChange(e.target.value)}
      error={error}
    />
  )
}
