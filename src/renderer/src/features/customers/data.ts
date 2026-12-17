import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { keys } from '@renderer/app/queries'
import { invoke, unwrap } from '@renderer/lib/bridge'

/** Mesma chave que a tela "Todas as OS" usa para o telefone do cliente. */
export const customerKey = (id: string) => ['customer', id] as const
export const customerHistoryKey = (id: string) => ['customers', 'history', id] as const

export function useCustomer(id: string) {
  return useQuery({
    queryKey: customerKey(id),
    queryFn: async () => unwrap(await invoke('customers:get', { id }))
  })
}

export function useCustomerEquipment(id: string) {
  return useQuery({
    queryKey: keys.equipment(id),
    queryFn: async () => unwrap(await invoke('equipment:list', { customerId: id }))
  })
}

/** Depois de gravar: a ficha, a lista de clientes e a busca do Abrir OS mostram o novo dado. */
export function useRefreshCustomer() {
  const qc = useQueryClient()
  return (id: string) => refreshCustomer(qc, id)
}

export function refreshCustomer(qc: QueryClient, id: string) {
  void qc.invalidateQueries({ queryKey: customerKey(id) })
  void qc.invalidateQueries({ queryKey: ['customers'] })
  void qc.invalidateQueries({ queryKey: keys.equipment(id) })
}
