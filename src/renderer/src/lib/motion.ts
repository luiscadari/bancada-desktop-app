import { useEffect, useState } from 'react'

/** Duração da saída de modais e menus (`--dur-fast` em app.css). */
export const EXIT_MS = 120

/**
 * Se o sistema aceita animação. Sem `matchMedia` (jsdom nos testes) responde false, para os
 * testes verem o estado final na hora.
 */
export function prefersMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Rola até o elemento só o necessário para ele aparecer, suave quando o sistema permite. */
export function revealElement(el: Element | null | undefined): void {
  el?.scrollIntoView?.({ block: 'nearest', behavior: prefersMotion() ? 'smooth' : 'auto' })
}

/** Rola um contêiner de volta ao topo (troca de tela ou de etapa). */
export function scrollToTop(el: Element | null | undefined): void {
  el?.scrollTo?.({ top: 0, behavior: prefersMotion() ? 'smooth' : 'auto' })
}

/**
 * Mantém o conteúdo montado por `ms` depois de `open` virar false, para a saída animada não
 * mostrar uma caixa vazia. Sem animação, desmonta na hora.
 */
export function useExitDelay(open: boolean, ms = EXIT_MS): boolean {
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  if (!open && mounted && !prefersMotion()) setMounted(false)
  useEffect(() => {
    if (open || !mounted) return
    const t = window.setTimeout(() => setMounted(false), ms)
    return () => window.clearTimeout(t)
  }, [open, mounted, ms])
  return open || mounted
}

/** Linhas que animam ao entrar; as de baixo já nascem fora da tela. */
const STAGGER_ROWS = 12
const STAGGER_MS = 24

/**
 * Entrada em cascata curta de uma linha de lista. Só anima ao montar (chave estável), então
 * uma OS nova que chega na fila entra subindo e as que já estavam não se mexem.
 */
export function rowEnter(index: number): { className?: string; style?: React.CSSProperties } {
  if (index >= STAGGER_ROWS) return {}
  return { className: 'animate-rise', style: { animationDelay: `${index * STAGGER_MS}ms` } }
}

/** Balança o elemento na horizontal, uma vez: "não foi". Sem remontar, então o foco fica. */
export function shake(el: Element | null | undefined): void {
  if (!el || !prefersMotion() || typeof el.animate !== 'function') return
  el.animate(
    [
      { transform: 'none' },
      { transform: 'translateX(-4px)' },
      { transform: 'translateX(4px)' },
      { transform: 'translateX(-3px)' },
      { transform: 'translateX(2px)' },
      { transform: 'none' }
    ],
    { duration: 320, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }
  )
}
