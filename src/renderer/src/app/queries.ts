import { useEffect, useState } from 'react'
import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ConnectivityState } from '@shared/ipc-contract'
import { invoke, ProblemError, unwrap } from '@renderer/lib/bridge'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Erro de sessão ou de regra não melhora repetindo; rede, uma vez só.
      retry: (count, e) => e instanceof ProblemError && e.problem.code === 'network_error' && count < 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000
    }
  }
})

export const keys = {
  orders: (branchId: string) => ['orders', branchId] as const,
  numbering: ['numbering'] as const,
  equipmentTypes: ['equipment-types'] as const,
  customers: (q: string) => ['customers', q] as const,
  equipment: (customerId: string) => ['equipment', customerId] as const,
  search: (branchId: string, q: string) => ['search', branchId, q] as const
}

export function useOrders(branchId: string) {
  const qc = useQueryClient()
  useEffect(
    () =>
      window.bancada.on('orders:changed', () => {
        void qc.invalidateQueries({ queryKey: ['orders'] })
        void qc.invalidateQueries({ queryKey: keys.numbering })
      }),
    [qc]
  )
  return useQuery({
    queryKey: keys.orders(branchId),
    queryFn: async () => unwrap(await invoke('orders:list', { branchId }))
  })
}

export function useEquipmentTypes() {
  return useQuery({
    queryKey: keys.equipmentTypes,
    queryFn: async () => unwrap(await invoke('equipment-types:list')),
    staleTime: 5 * 60_000
  })
}

export function useNumbering() {
  return useQuery({ queryKey: keys.numbering, queryFn: () => invoke('numbering:status') })
}

export function useConnectivity(): ConnectivityState {
  const [state, setState] = useState<ConnectivityState>({ online: true, checkedAt: new Date().toISOString() })
  useEffect(() => {
    let alive = true
    void invoke('connectivity:get').then((s) => alive && setState(s))
    const off = window.bancada.on('connectivity:changed', setState)
    return () => {
      alive = false
      off()
    }
  }, [])
  return state
}

/** Valor com atraso, para busca enquanto digita. */
export function useDebounced<T>(value: T, ms = 200): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** "Agora" que avança a cada minuto, para previsões e atrasos. */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}
