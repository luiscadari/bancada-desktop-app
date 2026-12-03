import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { useSession } from '@renderer/app/session'

/**
 * "Trocar usuário" e "Sair" passam por esta rota para que a navegação seja bloqueável: com
 * uma OS pela metade, a tela de Abrir OS pergunta antes de descartar.
 */
export function SessionExit({ kind }: { kind: 'lock' | 'logout' }) {
  const navigate = useNavigate()
  const { lock, logout } = useSession()
  useEffect(() => {
    let done = false
    void (kind === 'lock' ? lock() : logout()).then(() => {
      if (!done) navigate(kind === 'lock' ? '/trocar' : '/login', { replace: true })
    })
    return () => {
      done = true
    }
  }, [kind, lock, logout, navigate])
  return null
}
