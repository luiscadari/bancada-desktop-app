import { cx } from '@renderer/lib/cx'

/**
 * Ícones do design system: traço 1,75 em grade de 24, cor do texto ao lado.
 * Para os demais ícones use Lucide com `lucideProps` (mesmo traço).
 */
const ICONS = {
  search: ['M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14z', 'M20 20l-4-4'],
  qr: [
    'M4 4h6v6H4z',
    'M14 4h6v6h-6z',
    'M4 14h6v6H4z',
    'M14 14h2v2h-2z',
    'M18 18h2v2h-2z',
    'M14 18h2',
    'M18 14h2'
  ],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  cloudCheck: ['M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5A4.3 4.3 0 0 0 7 18z', 'M9.5 13.5l2 2l3.5-3.5'],
  refresh: ['M20 11a8 8 0 0 0-14.5-4.5L4 8', 'M4 4v4h4', 'M4 13a8 8 0 0 0 14.5 4.5L20 16', 'M20 20v-4h-4'],
  cloudOff: [
    'M7 18h10a4 4 0 0 0 1.8-.4',
    'M20.5 15A4 4 0 0 0 17.5 10A6 6 0 0 0 9 5.3',
    'M6.3 9.6A4.3 4.3 0 0 0 7 18',
    'M3 3l18 18'
  ],
  alert: ['M12 4l9 16H3z', 'M12 10v4', 'M12 17h.01'],
  clock: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 7v5l3 2'],
  user: ['M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', 'M4 20a8 8 0 0 1 16 0'],
  wrench: ['M14.5 6.5a4 4 0 0 0 5 5l-8 8a2 2 0 0 1-3-3l8-8a4 4 0 0 0-2-2z']
} as const

export type IconName = keyof typeof ICONS

export interface IconProps {
  name: IconName
  size?: number
  className?: string
}

export function Icon({ name, size = 16, className }: IconProps) {
  return (
    <svg
      className={cx('block flex-none', className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

/** Props padrão para ícones Lucide no app (16px, traço 1,75). */
export const lucideProps = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const
