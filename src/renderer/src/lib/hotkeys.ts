import { useEffect, useRef } from 'react'

/**
 * Atalho no formato do DS: "Ctrl K", "Ctrl Enter", "F2", "Esc". Ctrl também aceita a tecla
 * Command no macOS.
 */
export function matchesHotkey(e: KeyboardEvent, combo: string): boolean {
  const parts = combo.split(/[\s+]+/).map((p) => p.toLowerCase())
  const key = parts.at(-1) ?? ''
  const wantCtrl = parts.includes('ctrl')
  const wantShift = parts.includes('shift')
  const wantAlt = parts.includes('alt')
  if ((e.ctrlKey || e.metaKey) !== wantCtrl || e.shiftKey !== wantShift || e.altKey !== wantAlt) return false
  const pressed = e.key.toLowerCase()
  if (key === 'esc') return pressed === 'escape'
  return pressed === key
}

/** Atalho global (na janela). O handler mais recente é sempre o usado. */
export function useHotkey(
  combo: string,
  handler: (e: KeyboardEvent) => void,
  opts: { enabled?: boolean; allowInInputs?: boolean } = {}
): void {
  const ref = useRef(handler)
  useEffect(() => {
    ref.current = handler
  })
  const { enabled = true, allowInInputs = true } = opts
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (!matchesHotkey(e, combo)) return
      if (!allowInInputs && isTyping(e.target)) return
      // Com um modal aberto, os atalhos da tela de trás não valem.
      if (document.querySelector('dialog[open]')) return
      e.preventDefault()
      ref.current(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [combo, enabled, allowInInputs])
}

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return (
    !!el &&
    (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
  )
}
