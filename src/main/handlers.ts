import { isUuid } from '@shared/ids'
import { LOCAL_PROBLEMS, type Result } from '@shared/ipc-contract'
import type { SessionManager } from './api/session'
import type { AuthService } from './auth/auth-service'
import type { ConnectivityMonitor } from './connectivity'
import type { IpcHandlers } from './ipc'
import type { Numbering } from './numbering'
import type { OrdersService } from './orders'
import type { RegistryService } from './registry'
import type { SecureStore } from './store/secure-store'
import type { VaultData } from './store/vault'

export interface Services {
  auth: AuthService
  sessions: SessionManager
  connectivity: ConnectivityMonitor
  vault: SecureStore<VaultData>
  registry: RegistryService
  orders: OrdersService
  numbering: Numbering
}

/**
 * Ids vindos do renderer viram caminho de URL: só passam se forem UUID. Sem isso, um id ".."
 * levaria a chamada para outra rota da API (o Request normaliza segmentos de ponto).
 */
function withIds<T>(ids: unknown[], call: () => Promise<Result<T>>): Promise<Result<T>> {
  if (ids.every(isUuid)) return call()
  return Promise.resolve({ ok: false, problem: { ...LOCAL_PROBLEMS.invalidId } })
}

/** Liga cada canal do contrato IPC ao serviço que o atende. */
export function createHandlers({ auth, connectivity, registry, orders, numbering }: Services): IpcHandlers {
  return {
    'auth:bootstrap': () => auth.bootstrap(),
    'auth:login': (input) => auth.login(input),
    'auth:register-device': (input) => auth.registerDevice(input),
    'auth:cancel-device-setup': () => auth.cancelDeviceSetup(),
    'auth:unlock': (input) => auth.unlock(input),
    'auth:set-pin': (input) => auth.setPin(input),
    'auth:lock': () => auth.lock(),
    'auth:logout': () => auth.logout(),
    'auth:forget-user': (input) => auth.forgetUser(input),
    'connectivity:get': () => connectivity.current,

    'customers:search': ({ q }) => registry.searchCustomers(q),
    'customers:create': (input) => registry.createCustomer(input),
    'customers:get': ({ id }) => withIds([id], () => registry.getCustomer(id)),
    'customers:list': ({ q, cursor }) => registry.listCustomers(q, cursor),
    'customers:update': ({ id, patch }) => withIds([id], () => registry.updateCustomer(id, patch)),
    'customers:history': ({ customerId, cursor }) =>
      withIds([customerId], () => orders.customerHistory(customerId, cursor)),
    'contacts:create': ({ customerId, contact }) =>
      withIds([customerId], () => registry.createContact(customerId, contact)),
    'contacts:update': ({ customerId, contactId, patch }) =>
      withIds([customerId, contactId], () => registry.updateContact(customerId, contactId, patch)),
    'contacts:delete': ({ customerId, contactId }) =>
      withIds([customerId, contactId], () => registry.deleteContact(customerId, contactId)),
    'cost-centers:create': ({ customerId, costCenter }) =>
      withIds([customerId], () => registry.createCostCenter(customerId, costCenter)),
    'cost-centers:update': ({ customerId, costCenterId, patch }) =>
      withIds([customerId, costCenterId], () => registry.updateCostCenter(customerId, costCenterId, patch)),
    'equipment:list': ({ customerId }) => withIds([customerId], () => registry.listEquipment(customerId)),
    'equipment:create': (input) => registry.createEquipment(input),
    'equipment:update': ({ id, patch }) => withIds([id], () => registry.updateEquipment(id, patch)),
    'equipment-types:list': () => registry.listEquipmentTypes(),

    'orders:list': ({ branchId }) => orders.list(branchId),
    'orders:history': (input) => orders.history(input),
    'orders:technicians': ({ branchId }) => orders.technicians(branchId),
    'orders:create': (input) => orders.create(input),
    'orders:warranty': ({ equipmentId, serialNumber }) =>
      withIds([equipmentId], () => orders.warranty(equipmentId, serialNumber)),
    'numbering:status': () => numbering.status(),
    'search:global': ({ q, branchId }) => orders.search(q, branchId)
  }
}
