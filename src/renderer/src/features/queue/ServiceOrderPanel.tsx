import { useEffect, useRef } from 'react'
import { ChevronDown, ChevronUp, Maximize2, PanelRight, PictureInPicture2, X } from 'lucide-react'
import type { ServiceOrder } from '@shared/domain'
import { statusLabel } from '@shared/os-status'
import { Kbd, Menu, MenuItem, MenuLabel, Notice, StatusBadge } from '@renderer/ds'
import { PEEK_MODES, usePeekMode, type PeekMode } from '@renderer/app/peek-mode'
import { cx } from '@renderer/lib/cx'
import { formatCents, formatDateTime, formatDue } from '@renderer/lib/format'
import { matchesHotkey } from '@renderer/lib/hotkeys'
import { scrollToTop } from '@renderer/lib/motion'
import { isLate, readyDays } from './filters'

/** Troca o modo de exibição (lateral → centro → tela cheia) com a OS aberta. */
export const PEEK_TOGGLE_HOTKEY = 'Ctrl Shift P'

/** Posição da OS aberta na lista da tela, para trocar de OS sem fechar o pop-up. */
export interface PeekSiblings {
  /** Índice da OS aberta na lista visível (base 0). */
  index: number
  total: number
  step: (delta: 1 | -1) => void
}

interface Props {
  order: ServiceOrder
  now: number
  timeZone: string
  onClose: () => void
  /** Ausente quando a OS aberta não está na lista visível (ex.: aberta pela busca). */
  siblings?: PeekSiblings | null
}

const MODE_LABEL: Record<PeekMode, string> = {
  side: 'Na lateral',
  center: 'No centro da tela',
  full: 'Em tela cheia'
}
const MODE_ICON = { side: PanelRight, center: PictureInPicture2, full: Maximize2 }

/**
 * OS aberta na fila ou no histórico (Enter abre, Esc fecha). Abre no painel lateral, num pop-up
 * central ou cobrindo a tela, conforme a preferência do usuário, como o "peek" do Notion.
 * No centro e em tela cheia, ↑/↓ trocam para a OS anterior/próxima da lista.
 */
export function ServiceOrderPanel(props: Props) {
  const [mode, setMode] = usePeekMode()
  const { siblings } = props

  /** Teclas comuns aos três modos; devolve true se tratou a tecla. */
  const onKey = (e: React.KeyboardEvent) => {
    if (matchesHotkey(e.nativeEvent, PEEK_TOGGLE_HOTKEY)) {
      e.preventDefault()
      e.stopPropagation()
      setMode(PEEK_MODES[(PEEK_MODES.indexOf(mode) + 1) % PEEK_MODES.length]!)
      return true
    }
    if (
      mode !== 'side' &&
      siblings &&
      (e.key === 'ArrowDown' || e.key === 'ArrowUp') &&
      !e.defaultPrevented && // o menu de modo usa as setas para os próprios itens
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey
    ) {
      e.preventDefault()
      siblings.step(e.key === 'ArrowDown' ? 1 : -1)
      return true
    }
    return false
  }

  const frame = { ...props, mode, setMode, onKey }
  if (mode === 'center') return <CenterPeek {...frame} />
  if (mode === 'full') return <FullPeek {...frame} />
  return <SidePeek {...frame} />
}

interface FrameProps extends Props {
  mode: PeekMode
  setMode: (m: PeekMode) => void
  onKey: (e: React.KeyboardEvent) => boolean
}

function SidePeek({ order: o, now, timeZone, onClose, mode, setMode, onKey }: FrameProps) {
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    ref.current?.focus()
  }, [o.id])

  return (
    <aside
      ref={ref}
      tabIndex={-1}
      aria-label={`OS ${o.number}`}
      onKeyDown={(e) => {
        if (onKey(e)) return
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
      className="animate-slide-in-right flex w-[360px] flex-none flex-col border-l border-line bg-surface-raised outline-none"
    >
      <PeekHeader order={o} onClose={onClose} mode={mode} setMode={setMode} />
      <div key={o.id} className="scroll-area animate-peek-swap min-h-0 flex-1 px-5 py-4">
        <Alerts order={o} now={now} />
        <Facts order={o} now={now} timeZone={timeZone} />
        <Checklist order={o} />
        <History order={o} timeZone={timeZone} className="mt-6" />
      </div>
    </aside>
  )
}

function CenterPeek({ order: o, now, timeZone, onClose, mode, setMode, onKey, siblings }: FrameProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal?.()
  }, [])

  useEffect(() => {
    body.current?.focus()
    scrollToTop(body.current)
  }, [o.id])

  // Fecha o modal antes de devolver o foco à linha: com ele aberto, o resto da tela é inerte.
  const close = () => {
    if (ref.current?.open) ref.current.close()
    onClose()
  }

  return (
    <dialog
      ref={ref}
      aria-label={`OS ${o.number}`}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onMouseDown={(e) => {
        // Clique no fundo escurecido (fora da caixa) fecha.
        if (e.target === e.currentTarget) close()
      }}
      onKeyDown={onKey}
      className="m-auto max-h-[calc(100vh-64px)] w-[760px] max-w-[calc(100vw-48px)] rounded-lg border border-line bg-surface-raised p-0 text-ink shadow-overlay motion-overlay"
    >
      <div className="flex max-h-[inherit] flex-col">
        <PeekHeader order={o} onClose={close} mode={mode} setMode={setMode} siblings={siblings} wide />
        <div ref={body} tabIndex={-1} className="scroll-area min-h-0 flex-1 outline-none">
          <WideBody order={o} now={now} timeZone={timeZone} />
        </div>
        <StepHint siblings={siblings} />
      </div>
    </dialog>
  )
}

function FullPeek({ order: o, now, timeZone, onClose, mode, setMode, onKey, siblings }: FrameProps) {
  const ref = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.focus()
    scrollToTop(body.current)
  }, [o.id])

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={`OS ${o.number}`}
      onKeyDown={(e) => {
        if (onKey(e)) return
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
      className="animate-sheet-up absolute inset-0 z-10 flex flex-col bg-surface-raised outline-none"
    >
      <div className="border-b border-line">
        <div className="mx-auto max-w-[920px]">
          <PeekHeader order={o} onClose={onClose} mode={mode} setMode={setMode} siblings={siblings} wide />
        </div>
      </div>
      <div ref={body} className="scroll-area min-h-0 flex-1">
        <div className="mx-auto max-w-[920px]">
          <WideBody order={o} now={now} timeZone={timeZone} />
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto max-w-[920px]">
          <StepHint siblings={siblings} bare />
        </div>
      </div>
    </section>
  )
}

/** Corpo em duas colunas (pop-up e tela cheia): dados à esquerda, histórico à direita. */
function WideBody({ order: o, now, timeZone }: { order: ServiceOrder; now: number; timeZone: string }) {
  return (
    // `key` refaz a animação a cada troca de OS com as setas.
    <div key={o.id} className="animate-peek-swap px-6 py-5">
      <Alerts order={o} now={now} />
      <div className="grid grid-cols-[minmax(0,1fr)_240px] gap-8">
        <div className="min-w-0">
          <Facts order={o} now={now} timeZone={timeZone} />
          <Checklist order={o} />
        </div>
        <History order={o} timeZone={timeZone} className="border-l border-line pl-6" />
      </div>
    </div>
  )
}

/** Dica discreta de que ↑/↓ trocam de OS, só quando há outra OS para ir. */
function StepHint({ siblings, bare = false }: { siblings?: PeekSiblings | null; bare?: boolean }) {
  if (!siblings || siblings.total < 2) return null
  return (
    <p
      className={cx(
        'flex items-center gap-1.5 px-6 py-2.5 text-caption text-ink-muted',
        !bare && 'border-t border-line'
      )}
    >
      <Kbd>↑</Kbd>
      <Kbd>↓</Kbd>
      <span className="ml-0.5">para a OS anterior ou a próxima da lista</span>
    </p>
  )
}

const iconButton =
  'press inline-flex cursor-pointer rounded-md p-1.5 text-ink-muted hover:bg-surface-sunken hover:text-ink disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent'

function PeekHeader({
  order: o,
  onClose,
  mode,
  setMode,
  siblings,
  wide = false
}: {
  order: ServiceOrder
  onClose: () => void
  mode: PeekMode
  setMode: (m: PeekMode) => void
  siblings?: PeekSiblings | null
  wide?: boolean
}) {
  const ModeIcon = MODE_ICON[mode]
  const stepper = mode !== 'side' && siblings && siblings.total > 1 ? siblings : null
  return (
    <header className={cx('flex items-start gap-3 pt-5 pb-4', wide ? 'px-6' : 'border-b border-line px-5')}>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[20px] leading-7 font-medium" data-selectable>
          {o.number}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusBadge status={o.status} />
          {o.provisional ? (
            <StatusBadge status="recebida" tone="waiting">
              Número provisório
            </StatusBadge>
          ) : null}
          {o.warrantyReturn ? (
            <StatusBadge status="recebida" tone="progress">
              Retorno em garantia
            </StatusBadge>
          ) : null}
        </div>
      </div>
      <div className="-mr-2 flex items-center gap-0.5">
        {stepper ? (
          <>
            <span className="tabular mr-1 text-caption text-ink-muted" aria-live="polite">
              {stepper.index + 1} de {stepper.total}
            </span>
            <button
              type="button"
              aria-label="OS anterior"
              title="OS anterior (↑)"
              disabled={stepper.index <= 0}
              onClick={() => stepper.step(-1)}
              className={iconButton}
            >
              <ChevronUp size={18} strokeWidth={1.75} aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Próxima OS"
              title="Próxima OS (↓)"
              disabled={stepper.index >= stepper.total - 1}
              onClick={() => stepper.step(1)}
              className={iconButton}
            >
              <ChevronDown size={18} strokeWidth={1.75} aria-hidden />
            </button>
            <span aria-hidden className="mx-1 h-5 border-l border-line" />
          </>
        ) : null}
        <Menu
          ariaLabel="Como abrir a OS"
          label={<ModeIcon size={18} strokeWidth={1.75} aria-hidden />}
          triggerClassName={cx('h-auto px-1.5', iconButton)}
          width={232}
        >
          {(closeMenu) => (
            <>
              <MenuLabel>Abrir a OS</MenuLabel>
              {PEEK_MODES.map((m) => (
                <MenuItem
                  key={m}
                  checked={mode === m}
                  onClick={() => {
                    closeMenu()
                    setMode(m)
                  }}
                >
                  {MODE_LABEL[m]}
                </MenuItem>
              ))}
              <p className="px-2 pt-1.5 pb-1 text-caption text-ink-muted">
                Trocar com a OS aberta: <Kbd>{PEEK_TOGGLE_HOTKEY}</Kbd>
              </p>
            </>
          )}
        </Menu>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar OS"
          title="Fechar (Esc)"
          className={iconButton}
        >
          <X size={18} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
    </header>
  )
}

function Alerts({ order: o, now }: { order: ServiceOrder; now: number }) {
  const days = readyDays(o, now)
  return (
    <>
      {o.provisional ? (
        <Notice tone="offline" className="mb-4">
          Aberta sem internet e sem bloco de números. O número definitivo chega quando o computador
          sincronizar.
        </Notice>
      ) : null}
      {days !== null && days >= 30 ? (
        <Notice tone="danger" className="mb-4">
          Pronta há {days} dias. Avise o cliente de novo; depois do prazo da filial o equipamento pode ser
          considerado abandonado.
        </Notice>
      ) : null}
    </>
  )
}

function Facts({ order: o, now, timeZone }: { order: ServiceOrder; now: number; timeZone: string }) {
  const late = isLate(o, now)
  return (
    <dl className="grid grid-cols-[104px_1fr] gap-x-3 gap-y-3">
      <Term>Cliente</Term>
      <dd>
        <span className="font-medium">{o.customer.name}</span>
        {o.customer.phone ? (
          <span className="block text-ink-muted" data-selectable>
            {o.customer.phone}
          </span>
        ) : null}
      </dd>
      <Term>Equipamento</Term>
      <dd>
        {o.equipment.label}
        {o.equipment.serialNumber ? (
          <span className="block font-mono text-code text-ink-muted" data-selectable>
            {o.equipment.serialNumber}
          </span>
        ) : null}
      </dd>
      <Term>Defeito relatado</Term>
      <dd data-selectable>{o.reportedDefect}</dd>
      <Term>Previsão</Term>
      <dd className={late ? 'font-semibold text-status-alert' : undefined}>
        {formatDue(o.dueAt, now, timeZone)}
        {late ? ' (atrasada)' : ''}
      </dd>
      <Term>Técnico</Term>
      <dd>{o.technician?.name ?? <span className="text-ink-muted">Sem técnico</span>}</dd>
      <Term>Valor</Term>
      <dd className="tabular">
        {formatCents(o.totalCents) ??
          (o.preAuthorizedCents !== null ? (
            <>
              {formatCents(o.preAuthorizedCents)} <span className="text-ink-muted">pré-autorizado</span>
            </>
          ) : (
            <span className="text-ink-muted">Sem orçamento</span>
          ))}
      </dd>
      {o.accessories ? (
        <>
          <Term>Acessórios</Term>
          <dd>{o.accessories}</dd>
        </>
      ) : null}
    </dl>
  )
}

function Checklist({ order: o }: { order: ServiceOrder }) {
  return o.checklist.length ? (
    <section className="mt-6">
      <h2 className="text-heading">Checklist de entrada</h2>
      <ul className="mt-2 flex flex-col gap-1">
        {o.checklist.map((c) => (
          <li key={c.key} className="flex gap-2">
            <span className="flex-1 text-ink-muted">{c.label}</span>
            <span>{typeof c.value === 'boolean' ? (c.value ? 'Sim' : 'Não') : c.value}</span>
          </li>
        ))}
      </ul>
    </section>
  ) : null
}

function History({
  order: o,
  timeZone,
  className
}: {
  order: ServiceOrder
  timeZone: string
  className?: string
}) {
  return (
    <section className={className}>
      <h2 className="text-heading">Histórico</h2>
      <ol className="mt-3 flex flex-col">
        {o.history
          .slice()
          .reverse()
          .map((h, i) => (
            <li key={`${h.status}-${h.at}`} className="relative flex gap-3 pb-4 last:pb-0">
              <span
                aria-hidden
                className={
                  i === 0
                    ? 'mt-1.5 size-2 flex-none rounded-full bg-primary'
                    : 'mt-1.5 size-2 flex-none rounded-full border border-line-strong bg-surface-raised'
                }
              />
              <span className="min-w-0">
                <span className={i === 0 ? 'font-medium' : undefined}>{statusLabel(h.status)}</span>
                <span className="block text-caption text-ink-muted">
                  {formatDateTime(h.at, timeZone)} · {h.by}
                </span>
              </span>
            </li>
          ))}
      </ol>
    </section>
  )
}

function Term({ children }: { children: React.ReactNode }) {
  return <dt className="text-label text-ink-muted">{children}</dt>
}
