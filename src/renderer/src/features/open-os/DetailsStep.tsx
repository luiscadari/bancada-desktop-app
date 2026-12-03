import { TextArea, TextField } from '@renderer/ds'
import type { Draft } from './draft'

interface Props {
  draft: Draft
  errors: Record<string, string>
  onChange: (patch: Partial<Draft>) => void
}

/** Passo 4: defeito relatado, senha do equipamento, previsão e valor pré-autorizado (UC-01, 5). */
export function DetailsStep({ draft, errors, onChange }: Props) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <TextArea
        label="Defeito relatado *"
        autoFocus
        rows={4}
        value={draft.defect}
        onChange={(e) => onChange({ defect: e.target.value })}
        error={errors.defect}
        placeholder="O que o cliente contou, com as palavras dele"
        hint="Vai no comprovante de entrada."
        fieldClassName="col-span-2"
        maxLength={2000}
      />
      <div className="flex flex-col gap-1">
        <span id="due-label" className="text-label text-ink-muted">
          Previsão de entrega <span className="font-normal">(opcional)</span>
        </span>
        <div className="grid grid-cols-[1fr_112px] gap-2" role="group" aria-labelledby="due-label">
          <TextField
            label={<span className="sr-only">Data</span>}
            type="date"
            value={draft.dueDate}
            onChange={(e) => onChange({ dueDate: e.target.value })}
            aria-invalid={errors.due ? true : undefined}
            fieldClassName="gap-0"
          />
          <TextField
            label={<span className="sr-only">Hora</span>}
            type="time"
            value={draft.dueTime}
            onChange={(e) => onChange({ dueTime: e.target.value })}
            fieldClassName="gap-0"
          />
        </div>
        {errors.due ? <p className="text-caption text-danger">{errors.due}</p> : null}
      </div>
      <TextField
        label="Valor pré-autorizado"
        optional
        inputMode="decimal"
        value={draft.preAuthorized}
        onChange={(e) => onChange({ preAuthorized: e.target.value })}
        error={errors.preAuthorized}
        placeholder="R$ 0,00"
        hint="Até quanto o cliente autoriza sem novo contato."
      />
      <TextField
        label="Senha do equipamento"
        optional
        autoComplete="off"
        value={draft.devicePassword}
        onChange={(e) => onChange({ devicePassword: e.target.value })}
        hint="Fica só na OS, para o técnico testar. Não sai no comprovante."
        fieldClassName="col-span-2"
        maxLength={120}
      />
    </div>
  )
}
