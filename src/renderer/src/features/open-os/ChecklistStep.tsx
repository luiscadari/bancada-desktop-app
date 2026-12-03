import type { EquipmentType } from '@shared/domain'
import { Button, TextField } from '@renderer/ds'
import { YesNo } from './EquipmentStep'
import type { Draft } from './draft'

interface Props {
  type: EquipmentType | undefined
  draft: Draft
  errors: Record<string, string>
  onAnswer: (key: string, value: boolean | string) => void
  onAccessories: (v: string) => void
}

/** Passo 3: checklist de entrada do tipo de equipamento e acessórios (RN-05). */
export function ChecklistStep({ type, draft, errors, onAnswer, onAccessories }: Props) {
  const items = type?.checklist ?? []
  const checks = items.filter((i) => i.kind === 'check')
  const texts = items.filter((i) => i.kind === 'text')

  return (
    <div className="flex flex-col gap-6">
      {checks.length ? (
        <fieldset>
          <legend className="text-heading">Conferido na entrada</legend>
          <p className="text-ink-muted">
            Confira com o cliente no balcão. Itens marcados com * são obrigatórios.
          </p>
          <ul className="mt-3 overflow-hidden rounded-lg border border-line bg-surface-raised">
            {checks.map((item) => {
              const err = errors[`checklist.${item.key}`]
              const v = draft.checklist[item.key]
              return (
                <li
                  key={item.key}
                  className="flex min-h-12 items-center gap-4 border-b border-line px-4 py-2 last:border-b-0"
                >
                  <span className="flex-1">
                    {item.label}
                    {item.required ? <span className="text-ink-muted"> *</span> : null}
                    {err ? <span className="block text-caption text-danger">{err}</span> : null}
                  </span>
                  <YesNo
                    name={`chk-${item.key}`}
                    value={typeof v === 'boolean' ? v : null}
                    onChange={(val) => onAnswer(item.key, val)}
                    invalid={!!err}
                  />
                </li>
              )
            })}
          </ul>
        </fieldset>
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        {texts.map((item) => (
          <TextField
            key={item.key}
            label={`${item.label}${item.required ? ' *' : ''}`}
            optional={!item.required}
            value={typeof draft.checklist[item.key] === 'string' ? (draft.checklist[item.key] as string) : ''}
            onChange={(e) => onAnswer(item.key, e.target.value)}
            error={errors[`checklist.${item.key}`]}
            placeholder={
              item.key === 'physical_state' ? 'Ex.: risco na tampa, sem parafuso na base' : undefined
            }
            fieldClassName="col-span-2"
          />
        ))}
        <div className="col-span-2 flex items-end gap-2">
          <TextField
            label="Acessórios entregues *"
            value={draft.accessories}
            onChange={(e) => onAccessories(e.target.value)}
            error={errors.accessories}
            placeholder="Ex.: carregador, bolsa, cabo USB"
            fieldClassName="flex-1"
          />
          <Button className={errors.accessories ? 'mb-5' : undefined} onClick={() => onAccessories('Nenhum')}>
            Nenhum
          </Button>
        </div>
      </div>

      {!items.length ? (
        <p className="text-ink-muted">
          O tipo {type?.name ?? 'deste equipamento'} não tem checklist de entrada. Anote só os acessórios.
        </p>
      ) : null}
    </div>
  )
}
