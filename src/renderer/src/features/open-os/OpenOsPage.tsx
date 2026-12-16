import { useEffect, useRef, useState } from 'react'
import { Navigate, useBlocker, useLocation } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import type { ServiceOrder } from '@shared/domain'
import { equipmentLabel } from '@shared/domain'
import type { Problem } from '@shared/ipc-contract'
import { uuidv7 } from '@shared/ids'
import { Button, Dialog, Notice } from '@renderer/ds'
import { useEquipmentTypes, useNumbering } from '@renderer/app/queries'
import { useActiveSession } from '@renderer/app/session'
import { invoke } from '@renderer/lib/bridge'
import { cx } from '@renderer/lib/cx'
import { businessDaysFrom } from '@renderer/lib/format'
import { useHotkey } from '@renderer/lib/hotkeys'
import { revealElement, scrollToTop } from '@renderer/lib/motion'
import { useBranch } from '@renderer/features/shell/branch'
import { ChecklistStep } from './ChecklistStep'
import { CustomerStep } from './CustomerStep'
import { DetailsStep } from './DetailsStep'
import {
  emptyDraft,
  firstInvalidStep,
  STEPS,
  toCreateInput,
  validateStep,
  type Draft,
  type StepNumber
} from './draft'
import { EquipmentStep } from './EquipmentStep'
import { Receipt } from './Receipt'

export interface OpenOsLocationState {
  customerId?: string
  equipmentId?: string
}

/** Cada visita a /os/nova (F2, "Abrir outra OS") começa um rascunho novo. */
export function OpenOsPage() {
  const location = useLocation()
  const { canOpenOrders, deviceBranch } = useBranch()
  if (!canOpenOrders || !deviceBranch) return <Navigate to="/os" replace />
  return <OpenOsFlow key={location.key} prefill={(location.state ?? {}) as OpenOsLocationState} />
}

/** Contêiner de rolagem das etapas (por id: refs lidas nos handlers confundem o React Compiler). */
const STEP_SECTION_ID = 'abrir-os-etapa'

function OpenOsFlow({ prefill }: { prefill: OpenOsLocationState }) {
  const session = useActiveSession()
  const { deviceBranch } = useBranch()
  const tz = deviceBranch!.timezone
  const types = useEquipmentTypes()
  const numbering = useNumbering()
  const qc = useQueryClient()
  const [orderId] = useState(() => uuidv7())
  const [step, setStep] = useState<StepNumber>(1)
  // Para que lado a etapa nova entra: avançar vem da direita, voltar vem da esquerda.
  const [direction, setDirection] = useState<1 | -1>(1)
  const [shownStep, setShownStep] = useState(step)
  if (shownStep !== step) {
    setShownStep(step)
    setDirection(step < shownStep ? -1 : 1)
  }
  const [reached, setReached] = useState<StepNumber>(1)
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(businessDaysFrom(Date.now(), 3, tz)))
  const [showErrors, setShowErrors] = useState<Set<StepNumber>>(new Set())
  const [problem, setProblem] = useState<Problem | null>(null)
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState<ServiceOrder | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const type = types.data?.find((t) => t.id === draft.equipment?.type_id)
  const now = Date.now()
  const errors = showErrors.has(step) ? validateStep(step, draft, type, now, tz) : {}
  const dirty = !created && (draft.customer !== null || draft.defect.trim() !== '')

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && !busy && currentLocation.key !== nextLocation.key
  )

  // Vindo da busca global: cliente (e talvez equipamento) já escolhidos.
  useEffect(() => {
    if (!prefill.customerId) return
    let alive = true
    void invoke('customers:get', { id: prefill.customerId }).then((r) => {
      if (!alive || !r.ok) return
      setDraft((d) => ({ ...d, customer: r.data }))
      go(2)
    })
    return () => {
      alive = false
    }
  }, [prefill.customerId])

  function go(n: StepNumber) {
    setStep(n)
    scrollToTop(document.getElementById(STEP_SECTION_ID))
    setReached((r) => (n > r ? n : r))
    setProblem(null)
    requestAnimationFrame(() => {
      if (!document.activeElement || document.activeElement === document.body) headingRef.current?.focus()
    })
  }

  function patch(p: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...p }))
  }

  function next() {
    const e = validateStep(step, draft, type, Date.now(), tz)
    if (Object.keys(e).length) {
      setShowErrors((s) => new Set(s).add(step))
      // Leva ao primeiro campo com problema, rolando até ele.
      requestAnimationFrame(() => {
        const bad = document
          .getElementById(STEP_SECTION_ID)
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        if (!bad) return
        bad.focus({ preventScroll: true })
        revealElement(bad)
      })
      return
    }
    if (step < 4) go((step + 1) as StepNumber)
    else void submit()
  }

  async function submit() {
    if (busy) return
    const bad = firstInvalidStep(draft, type, Date.now(), tz)
    if (bad) {
      setShowErrors((s) => new Set(s).add(bad))
      go(bad)
      return
    }
    setBusy(true)
    setProblem(null)
    const r = await invoke('orders:create', toCreateInput(orderId, draft, type, tz))
    setBusy(false)
    if (!r.ok) {
      setProblem(r.problem)
      return
    }
    void qc.invalidateQueries({ queryKey: ['orders'] })
    void qc.invalidateQueries({ queryKey: ['numbering'] })
    setCreated(r.data)
  }

  useHotkey('Ctrl Enter', next, { enabled: !created })

  if (created) return <Receipt order={created} timeZone={tz} />

  const summary: Record<StepNumber, string | null> = {
    1: draft.customer?.name ?? null,
    2: draft.equipment ? equipmentLabel(type?.name, draft.equipment) : null,
    3:
      reached > 3
        ? `${Object.values(draft.checklist).filter((v) => v !== undefined && v !== '').length} itens conferidos`
        : null,
    4: draft.defect.trim() || null
  }
  const current = STEPS.find((s) => s.n === step)!

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-4 border-b border-line px-6 py-4">
        <div className="min-w-0">
          <h1 className="text-title">Abrir OS</h1>
          <p className="text-ink-muted">
            {deviceBranch!.name} · {session.device?.name}
          </p>
        </div>
        <p className="ml-auto text-right text-caption text-ink-muted" aria-live="polite">
          {numbering.data
            ? numbering.data.remaining > 0
              ? `${numbering.data.remaining} números de OS guardados neste computador`
              : 'Sem números guardados: a OS pega um bloco novo ao concluir'
            : null}
        </p>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[248px_1fr]">
        <nav aria-label="Passos para abrir a OS" className="border-r border-line bg-surface-sunken px-3 py-5">
          <ol className="flex flex-col gap-1">
            {STEPS.map((s) => {
              const isCurrent = s.n === step
              const done =
                s.n < reached ||
                (s.n !== step &&
                  Object.keys(validateStep(s.n, draft, type, now, tz)).length === 0 &&
                  s.n <= reached)
              const enabled = s.n <= reached
              return (
                <li key={s.n}>
                  <button
                    type="button"
                    disabled={!enabled}
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() => go(s.n)}
                    className={cx(
                      'press flex w-full items-start gap-3 rounded-md px-2 py-2 text-left',
                      enabled ? 'cursor-pointer hover:bg-surface-raised' : 'cursor-default',
                      isCurrent && 'bg-surface-raised'
                    )}
                  >
                    <span
                      aria-hidden
                      className={cx(
                        'mt-px inline-flex size-6 flex-none items-center justify-center rounded-full border text-label',
                        'transition-colors duration-(--dur-base) ease-out',
                        isCurrent
                          ? 'border-primary bg-primary text-on-primary'
                          : done
                            ? 'border-primary bg-primary-soft text-primary'
                            : 'border-line-strong text-ink-muted'
                      )}
                    >
                      {done && !isCurrent ? (
                        <Check size={14} strokeWidth={2.25} className="animate-pop" />
                      ) : (
                        s.n
                      )}
                    </span>
                    <span className="min-w-0">
                      <span
                        className={cx(
                          'block',
                          isCurrent ? 'font-semibold' : enabled ? 'text-ink' : 'text-ink-muted'
                        )}
                      >
                        {s.title}
                      </span>
                      {summary[s.n] && s.n !== step ? (
                        <span className="block truncate text-caption text-ink-muted">{summary[s.n]}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        <section
          id={STEP_SECTION_ID}
          className="scroll-area min-h-0 px-8 py-6"
          aria-labelledby="passo-titulo"
        >
          <div
            key={step}
            className={cx(
              'max-w-[760px]',
              direction > 0 ? 'animate-slide-in-right' : 'animate-slide-in-left'
            )}
          >
            <h2 id="passo-titulo" ref={headingRef} tabIndex={-1} className="mb-4 text-heading outline-none">
              {current.title}
            </h2>
            {problem ? (
              <Notice tone="danger" className="mb-4">
                {problem.detail}
              </Notice>
            ) : null}

            {step === 1 ? (
              <CustomerStep
                selected={draft.customer}
                error={errors.customer}
                onSelect={(c) => {
                  patch({ customer: c, equipment: null, warranty: null, warrantyReturn: null, checklist: {} })
                  if (c) go(2)
                }}
              />
            ) : null}
            {step === 2 && draft.customer ? (
              <EquipmentStep
                customer={draft.customer}
                selected={draft.equipment}
                warranty={draft.warranty}
                warrantyReturn={draft.warrantyReturn}
                preselectId={prefill.equipmentId}
                timeZone={tz}
                errors={errors}
                onSelect={(e, warranty) =>
                  setDraft((d) => ({
                    ...d,
                    equipment: e,
                    warranty,
                    warrantyReturn: d.equipment?.id === e?.id ? d.warrantyReturn : null,
                    checklist: d.equipment?.type_id === e?.type_id ? d.checklist : {}
                  }))
                }
                onWarrantyReturn={(v) => patch({ warrantyReturn: v })}
              />
            ) : null}
            {step === 3 ? (
              <ChecklistStep
                type={type}
                draft={draft}
                errors={errors}
                onAnswer={(key, value) =>
                  setDraft((d) => ({ ...d, checklist: { ...d.checklist, [key]: value } }))
                }
                onAccessories={(v) => patch({ accessories: v })}
              />
            ) : null}
            {step === 4 ? <DetailsStep draft={draft} errors={errors} onChange={patch} /> : null}
          </div>
        </section>
      </div>

      <footer className="flex items-center gap-3 border-t border-line bg-surface px-6 py-3">
        <Button variant="ghost" onClick={() => go((step - 1) as StepNumber)} disabled={step === 1 || busy}>
          Voltar
        </Button>
        <p className="ml-auto text-caption text-ink-muted">
          Passo {step} de {STEPS.length}
        </p>
        <Button variant="primary" shortcut="Ctrl Enter" onClick={next} disabled={busy}>
          {step < 4 ? 'Continuar' : busy ? 'Abrindo…' : 'Abrir OS'}
        </Button>
      </footer>

      <Dialog
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Descartar esta OS?"
        description="O que foi preenchido até aqui se perde. Clientes e equipamentos cadastrados continuam salvos."
        width={440}
        footer={
          <>
            <Button onClick={() => blocker.reset?.()}>Continuar preenchendo</Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Descartar OS
            </Button>
          </>
        }
      >
        <p className="text-ink-muted">A OS ainda não foi aberta e não tem número.</p>
      </Dialog>
    </div>
  )
}
