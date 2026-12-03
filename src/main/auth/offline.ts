/** ADR-07: sem falar com o servidor, a sessão local vale por até 7 dias. */
export const OFFLINE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

export function withinOfflineWindow(lastOnlineAt: string, now: number): boolean {
  const last = Date.parse(lastOnlineAt)
  return Number.isFinite(last) && now - last <= OFFLINE_WINDOW_MS && now >= last - 5 * 60 * 1000
}
