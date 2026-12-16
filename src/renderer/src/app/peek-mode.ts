import { useSyncExternalStore } from 'react'

/** Como a OS abre ao ser clicada: painel à direita, pop-up no centro ou ocupando a tela. */
export type PeekMode = 'side' | 'center' | 'full'

export const PEEK_MODES: readonly PeekMode[] = ['side', 'center', 'full']

const KEY = 'bancada.osPeek'
const listeners = new Set<() => void>()

function read(): PeekMode {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'center' || v === 'full') return v
  } catch {
    /* sem armazenamento: usa o padrão */
  }
  return 'side'
}

let current: PeekMode = read()

export function setPeekMode(mode: PeekMode): void {
  current = mode
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    /* preferência só nesta sessão */
  }
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Preferência global (vale na fila e em "Todas as OS"), guardada neste computador. */
export function usePeekMode(): [PeekMode, (m: PeekMode) => void] {
  const mode = useSyncExternalStore(subscribe, () => current)
  return [mode, setPeekMode]
}

/** Só para testes: relê o armazenamento. */
export function resetPeekModeForTests(): void {
  current = read()
  listeners.forEach((l) => l())
}
