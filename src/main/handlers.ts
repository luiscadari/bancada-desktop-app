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
    'customers:get': ({ id }) => registry.getCustomer(id),
    'customers:list': ({ q, cursor }) => registry.listCustomers(q, cursor),
    'customers:update': ({ id, patch }) => registry.updateCustomer(id, patch),
    'customers:history': ({ customerId, cursor }) => orders.customerHistory(customerId, cursor),
    'contacts:create': ({ customerId, contact }) => registry.createContact(customerId, contact),
    'contacts:update': ({ customerId, contactId, patch }) =>
      registry.updateContact(customerId, contactId, patch),
    'contacts:delete': ({ customerId, contactId }) => registry.deleteContact(customerId, contactId),
    'cost-centers:create': ({ customerId, costCenter }) => registry.createCostCenter(customerId, costCenter),
    'cost-centers:update': ({ customerId, costCenterId, patch }) =>
      registry.updateCostCenter(customerId, costCenterId, patch),
    'equipment:list': ({ customerId }) => registry.listEquipment(customerId),
    'equipment:create': (input) => registry.createEquipment(input),
    'equipment:update': ({ id, patch }) => registry.updateEquipment(id, patch),
    'equipment-types:list': () => registry.listEquipmentTypes(),

    'orders:list': ({ branchId }) => orders.list(branchId),
    'orders:history': (input) => orders.history(input),
    'orders:technicians': ({ branchId }) => orders.technicians(branchId),
    'orders:create': (input) => orders.create(input),
    'orders:warranty': ({ equipmentId, serialNumber }) => orders.warranty(equipmentId, serialNumber),
    'numbering:status': () => numbering.status(),
    'search:global': ({ q, branchId }) => orders.search(q, branchId)
  }
}
