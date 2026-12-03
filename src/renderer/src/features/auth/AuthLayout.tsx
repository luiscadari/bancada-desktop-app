import symbol from '@renderer/assets/logos/bancada-simbolo.svg'

/**
 * Moldura das telas de entrada: à esquerda, a placa perfurada do Cover do DS (laje petróleo
 * com furos na cor da superfície e um furo aceso em âmbar, a luminária da bancada); à
 * direita, o formulário. É o único momento "de marca" do app; o resto é ferramenta.
 */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid h-full grid-cols-[minmax(420px,44%)_1fr] bg-surface">
      <aside className="relative flex flex-col overflow-hidden border-r border-line bg-surface-sunken">
        <Pegboard />
        <div className="relative mt-auto px-12 pb-12">
          <p className="text-[64px] leading-[0.95] font-semibold tracking-[-0.02em] text-ink">Bancada</p>
          <p className="mt-3 ml-1 text-ink-muted">Cada equipamento, da entrada à entrega.</p>
        </div>
      </aside>
      <main className="flex min-h-0 flex-col overflow-y-auto">
        <div className="my-auto w-full max-w-[400px] px-12 py-10">
          <img src={symbol} alt="" className="mb-8 size-10" />
          {children}
        </div>
      </main>
    </div>
  )
}

/** Composição do Cover: blocos em múltiplos de 8, furos com passo de 24 e raio 4. */
function Pegboard() {
  const holes: [number, number][] = []
  const rows = [
    [80, 24, 6],
    [80, 48, 6],
    [80, 72, 6],
    [80, 96, 6],
    [104, 120, 5],
    [152, 144, 3],
    [200, 168, 1]
  ] as const
  for (const [x0, y, n] of rows) for (let i = 0; i < n; i++) holes.push([x0 + i * 24, y])
  return (
    <svg
      viewBox="0 0 520 288"
      className="relative -mt-2 w-[118%] max-w-none"
      aria-hidden="true"
      preserveAspectRatio="xMinYMin meet"
    >
      <rect className="fill-primary" x="24" y="-24" width="208" height="264" rx="10" />
      <rect className="fill-primary-soft" x="248" y="32" width="96" height="72" rx="10" />
      <rect className="fill-accent" x="248" y="120" width="96" height="120" rx="10" />
      <rect className="fill-ink" x="360" y="32" width="176" height="208" rx="10" />
      {holes.map(([cx, cy]) =>
        cx === 128 && cy === 72 ? null : (
          <circle key={`${cx}-${cy}`} className="fill-surface-sunken" cx={cx} cy={cy} r="4" />
        )
      )}
      <circle className="animate-lamp fill-accent" cx="128" cy="72" r="4" />
    </svg>
  )
}
