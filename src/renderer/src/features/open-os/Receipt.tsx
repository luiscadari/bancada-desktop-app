import { useNavigate } from 'react-router'
import { Printer, Tag } from 'lucide-react'
import type { ServiceOrder } from '@shared/domain'
import { Button, Notice, StatusBadge } from '@renderer/ds'
import { useNow } from '@renderer/app/queries'
import { formatCents, formatDateTime, formatDue } from '@renderer/lib/format'

/** Depois de abrir: o número da OS em destaque e o que vai no comprovante (RN-06). */
export function Receipt({ order: o, timeZone }: { order: ServiceOrder; timeZone: string }) {
  const navigate = useNavigate()
  const now = useNow()
  return (
    <div className="h-full overflow-y-auto px-8 py-8">
      <div className="max-w-[640px]">
        <p className="text-ink-muted" role="status">
          OS aberta em {formatDateTime(o.createdAt, timeZone)} por {o.createdBy}.
        </p>
        <p
          className="mt-2 font-mono text-[40px] leading-[48px] font-medium tracking-[-0.01em]"
          data-selectable
        >
          {o.number}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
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

        {o.provisional ? (
          <Notice tone="offline" className="mt-4">
            Sem internet e sem números guardados, a OS recebeu um número provisório. Ele vai marcado no
            comprovante e é trocado pelo definitivo quando o computador sincronizar.
          </Notice>
        ) : null}

        <dl className="mt-6 grid grid-cols-[152px_1fr] gap-x-4 gap-y-3 border-t border-line pt-6">
          <dt className="text-label text-ink-muted">Cliente</dt>
          <dd>
            {o.customer.name}
            {o.customer.phone ? <span className="text-ink-muted"> · {o.customer.phone}</span> : null}
          </dd>
          <dt className="text-label text-ink-muted">Equipamento</dt>
          <dd>
            {o.equipment.label}
            {o.equipment.serialNumber ? (
              <span className="ml-2 font-mono text-code text-ink-muted">{o.equipment.serialNumber}</span>
            ) : null}
          </dd>
          <dt className="text-label text-ink-muted">Defeito relatado</dt>
          <dd>{o.reportedDefect}</dd>
          <dt className="text-label text-ink-muted">Acessórios</dt>
          <dd>{o.accessories}</dd>
          <dt className="text-label text-ink-muted">Previsão</dt>
          <dd>
            {o.dueAt
              ? `${formatDue(o.dueAt, now, timeZone)} (${formatDateTime(o.dueAt, timeZone).replace(' ', ' às ')})`
              : 'Sem previsão'}
          </dd>
          {o.preAuthorizedCents !== null ? (
            <>
              <dt className="text-label text-ink-muted">Pré-autorizado</dt>
              <dd className="tabular">{formatCents(o.preAuthorizedCents)}</dd>
            </>
          ) : null}
        </dl>

        <div className="mt-8 flex flex-wrap items-center gap-2">
          <Button variant="primary" shortcut="F2" onClick={() => navigate('/os/nova', { state: {} })}>
            Abrir outra OS
          </Button>
          <Button onClick={() => navigate(`/os?os=${o.id}`)}>Ver na fila</Button>
          <Button disabled>
            <Printer size={16} strokeWidth={1.75} aria-hidden />
            Imprimir comprovante
          </Button>
          <Button disabled>
            <Tag size={16} strokeWidth={1.75} aria-hidden />
            Imprimir etiqueta
          </Button>
        </div>
        <p className="mt-2 text-caption text-ink-muted">
          A impressão do comprovante e da etiqueta com QR code chega numa próxima versão.
        </p>
      </div>
    </div>
  )
}
