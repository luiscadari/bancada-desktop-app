import { useNavigate, useParams } from 'react-router'
import { Button } from '@renderer/ds'
import { MODULES } from './Sidebar'

/** Módulos que ainda não fazem parte desta versão do app. */
export function ComingSoonPage() {
  const { modulo = '' } = useParams()
  const navigate = useNavigate()
  const name = MODULES[modulo] ?? 'Este módulo'
  return (
    <div className="px-6 pt-5">
      <h1 className="text-title">{name}</h1>
      <div className="mt-6 max-w-[480px] rounded-lg border border-dashed border-line-strong px-6 py-8">
        <p className="text-heading">{name} ainda não está disponível nesta versão.</p>
        <p className="mt-1 text-ink-muted">
          Por enquanto, o app cobre a fila de OS e a abertura de OS no balcão.
        </p>
        <Button className="mt-4" onClick={() => navigate('/os')}>
          Ir para a fila de OS
        </Button>
      </div>
    </div>
  )
}
