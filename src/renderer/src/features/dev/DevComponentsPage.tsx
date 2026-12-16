import { useState } from 'react'
import { OS_STATUSES } from '@shared/os-status'
import {
  Button,
  Checkbox,
  Dialog,
  Icon,
  QueueHeader,
  QueueRow,
  QueueTable,
  SearchBar,
  SelectField,
  SkeletonTable,
  StatusBadge,
  SyncIndicator,
  TextArea,
  TextField,
  type IconName
} from '@renderer/ds'
import { useTheme, type ThemeChoice } from '@renderer/app/theme'
import logoLight from '@renderer/assets/logos/bancada-logo.svg'
import logoDark from '@renderer/assets/logos/bancada-logo-escuro.svg'
import symbol from '@renderer/assets/logos/bancada-simbolo.svg'

/**
 * Página só de desenvolvimento: os componentes do design system portados para TSX,
 * para conferir lado a lado com os preview.html do DS, nos dois temas.
 */
export function DevComponentsPage() {
  const { choice, resolved, setChoice } = useTheme()
  const [selected, setSelected] = useState('MAT-000123')
  const [dialogOpen, setDialogOpen] = useState(false)
  const icons: IconName[] = [
    'search',
    'qr',
    'check',
    'cloudCheck',
    'refresh',
    'cloudOff',
    'alert',
    'clock',
    'user',
    'wrench'
  ]

  return (
    <div className="scroll-area h-full">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 py-6">
        <header className="flex items-center gap-4 border-b border-line pb-4">
          <img src={resolved === 'dark' ? logoDark : logoLight} alt="Bancada" className="h-8" />
          <h1 className="text-title">Componentes do design system</h1>
          <div className="ml-auto flex gap-1" role="radiogroup" aria-label="Tema">
            {(['light', 'dark', 'system'] as ThemeChoice[]).map((c) => (
              <Button
                key={c}
                size="sm"
                variant={choice === c ? 'primary' : 'secondary'}
                role="radio"
                aria-checked={choice === c}
                onClick={() => setChoice(c)}
              >
                {c === 'light' ? 'Claro' : c === 'dark' ? 'Escuro' : 'Sistema'}
              </Button>
            ))}
          </div>
        </header>

        <Section title="Button">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" shortcut="F2">
              Abrir OS
            </Button>
            <Button>Registrar aprovação</Button>
            <Button variant="ghost">Ver histórico</Button>
            <Button variant="danger">Cancelar OS</Button>
            <Button size="sm">Imprimir etiqueta</Button>
            <Button variant="primary" disabled>
              Entregar equipamento
            </Button>
          </div>
        </Section>

        <Section title="StatusBadge">
          <div className="flex flex-wrap gap-2">
            {OS_STATUSES.map((s) => (
              <StatusBadge key={s} status={s} />
            ))}
            <StatusBadge status="pronta" tone="alert">
              Pronta há 32 dias
            </StatusBadge>
          </div>
        </Section>

        <Section title="SearchBar">
          <SearchBar onScan={() => undefined} />
        </Section>

        <Section title="QueueRow">
          <QueueTable>
            <QueueHeader />
            {[
              {
                numero: 'MAT-000123',
                status: 'em-execucao' as const,
                cliente: 'Contabilidade Ribeiro Ltda.',
                equipamento: 'Impressora · HP LaserJet M428',
                tecnico: 'Diego',
                previsao: 'Hoje 17h',
                valor: 'R$ 380,00'
              },
              {
                numero: 'MAT-000119',
                status: 'aguardando-aprovacao' as const,
                cliente: 'Marina Albuquerque',
                equipamento: 'Notebook · Dell Inspiron 15 3520',
                tecnico: 'Carla',
                previsao: '22/11',
                atrasada: true,
                valor: 'R$ 640,00'
              },
              {
                numero: 'MAT-000127',
                status: 'recebida' as const,
                cliente: 'José Carlos Prado',
                equipamento: 'Desktop · Positivo Master D610',
                previsao: '28/11'
              },
              {
                numero: 'MAT-000098',
                status: 'pronta' as const,
                cliente: 'Escola Pequeno Saber',
                equipamento: 'Impressora · Epson L3250',
                tecnico: 'Diego',
                previsao: '24/10',
                valor: 'R$ 210,00',
                badge: (
                  <StatusBadge status="pronta" tone="alert">
                    Pronta há 32 dias
                  </StatusBadge>
                )
              }
            ].map((r) => (
              <QueueRow
                key={r.numero}
                {...r}
                selected={selected === r.numero}
                onClick={() => setSelected(r.numero)}
              />
            ))}
          </QueueTable>
        </Section>

        <Section title="SkeletonTable">
          <SkeletonTable label="Carregando a fila…" rows={3} />
        </Section>

        <Section title="SyncIndicator">
          <div className="flex flex-wrap items-center gap-3">
            <SyncIndicator state="synced" lastSync="há 2 min" />
            <SyncIndicator state="syncing" pending={3} />
            <SyncIndicator state="offline" pending={4} onClick={() => undefined} />
            <SyncIndicator state="conflict" pending={2} onClick={() => undefined} />
          </div>
        </Section>

        <Section title="Icon">
          <div className="flex flex-wrap gap-4 text-ink-muted">
            {icons.map((n) => (
              <span key={n} className="flex flex-col items-center gap-1">
                <Icon name={n} size={20} />
                <span className="text-caption">{n}</span>
              </span>
            ))}
          </div>
        </Section>

        <Section title="Campos (novos, só com tokens do DS)">
          <div className="grid max-w-[720px] grid-cols-2 gap-4">
            <TextField label="Nome do cliente" placeholder="Nome completo ou razão social" />
            <TextField
              label="Telefone"
              placeholder="(11) 90000-0000"
              hint="Usado para avisar quando a OS ficar pronta."
            />
            <TextField label="Número de série" code defaultValue="CNB1K23456" />
            <TextField
              label="E-mail"
              defaultValue="ana@"
              error="Digite um e-mail completo, como ana@loja.com.br."
            />
            <SelectField label="Tipo de equipamento" defaultValue="impressora">
              <option value="impressora">Impressora</option>
              <option value="notebook">Notebook</option>
              <option value="desktop">Desktop</option>
            </SelectField>
            <TextField label="Valor pré-autorizado" optional placeholder="R$ 0,00" />
            <TextArea
              label="Defeito relatado"
              fieldClassName="col-span-2"
              placeholder="O que o cliente contou"
            />
            <div className="col-span-2 flex flex-col">
              <Checkbox label="Cabo de força" defaultChecked />
              <Checkbox label="Carregador" description="Anote o modelo no campo de acessórios." />
              <Checkbox label="Bandeja de papel" disabled />
            </div>
          </div>
        </Section>

        <Section title="Dialog">
          <div>
            <Button onClick={() => setDialogOpen(true)}>Cadastrar cliente</Button>
          </div>
          <Dialog
            open={dialogOpen}
            onClose={() => setDialogOpen(false)}
            title="Cadastro rápido de cliente"
            description="Só o essencial para abrir a OS. O resto pode ser completado depois."
            footer={
              <>
                <Button onClick={() => setDialogOpen(false)}>Voltar</Button>
                <Button variant="primary" shortcut="Ctrl Enter">
                  Cadastrar cliente
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-4">
              <TextField label="Nome" autoFocus />
              <TextField label="Telefone" />
            </div>
          </Dialog>
        </Section>

        <Section title="Logos">
          <div className="flex items-center gap-6">
            <img src={symbol} alt="" className="size-12" />
            <img src={logoLight} alt="" className="h-10 rounded-md bg-[#f6f5f2] p-2" />
            <img src={logoDark} alt="" className="h-10 rounded-md bg-[#141918] p-2" />
          </div>
        </Section>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-heading">{title}</h2>
      {children}
    </section>
  )
}
