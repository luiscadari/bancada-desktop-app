/**
 * Contrato entre o renderer e o processo principal. O renderer não fala HTTP nem vê tokens:
 * chama `window.bancada.*`, que vira `ipcRenderer.invoke(canal)`, e o main responde com
 * `Result<T>`. Os tipos de dados vêm de `api-types.ts` (gerado do OpenAPI da bancada-api).
 */
import type { components } from './api-types'
import type {
  Contact,
  ContactInput,
  ContactUpdate,
  CostCenter,
  CostCenterInput,
  CostCenterUpdate,
  CreateOrderInput,
  Customer,
  CustomerCreate,
  CustomerHistoryPage,
  CustomerPage,
  CustomerUpdate,
  Equipment,
  EquipmentCreate,
  EquipmentUpdate,
  EquipmentType,
  GlobalSearchResult,
  NumberingStatus,
  OrderHistoryPage,
  OrderHistoryQuery,
  ServiceOrder,
  TechnicianOption,
  WarrantyInfo
} from './domain'

type Schemas = components['schemas']
export type Role = Schemas['Role']
export type Grant = Schemas['Grant']
export type AccountStatus = Schemas['AccountStatus']

/** Erro no formato problem+json da API, mais os códigos locais do app (rede, PIN, offline). */
export interface Problem {
  status: number
  code: string
  detail: string
  errors?: { field: string; message: string }[]
}

export type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem }

export interface BranchView {
  id: string
  name: string
  osPrefix: string
  timezone: string
  /** Configuração da filial: técnico pode abrir e entregar OS (matriz de permissões). */
  technicianCanOpen: boolean
}

export interface DeviceView {
  id: string
  name: string
  branchId: string
}

export interface SessionView {
  user: { id: string; name: string; email: string; grants: Grant[] }
  account: { id: string; tradeName: string; status: AccountStatus; trialEndsAt: string | null }
  /** Filiais que o usuário acessa. */
  branches: BranchView[]
  /** Este computador, depois de registrado na conta. */
  device: DeviceView | null
  /** `offline`: o servidor não respondeu e a sessão vale pelo /me em cache (ADR-07, até 7 dias). */
  mode: 'online' | 'offline'
  /** Último contato bem-sucedido com o servidor (ISO). */
  lastOnlineAt: string
  hasPin: boolean
  /** O sistema operacional oferece cofre para guardar o PIN e a sessão (safeStorage). */
  canStoreSecrets: boolean
}

/** Usuário lembrado neste computador, para a troca rápida por PIN. */
export interface RememberedUserView {
  id: string
  name: string
  email: string
  hasPin: boolean
}

export interface BootState {
  session: SessionView | null
  users: RememberedUserView[]
  deviceRegistered: boolean
}

export type LoginOutcome =
  | { kind: 'signed-in'; session: SessionView }
  /** Primeiro login neste computador: escolher filial e nome do dispositivo. */
  | { kind: 'needs-device'; userName: string; branches: BranchView[] }

export interface ConnectivityState {
  online: boolean
  checkedAt: string
}

/** Canais `invoke` (renderer → main). Cada entrada: argumentos → resposta. */
export interface IpcInvokeMap {
  'auth:bootstrap': () => BootState
  'auth:login': (input: { email: string; password: string }) => Result<LoginOutcome>
  'auth:register-device': (input: { branchId: string; name: string }) => Result<SessionView>
  'auth:cancel-device-setup': () => void
  'auth:unlock': (input: { userId: string; pin: string }) => Result<SessionView>
  'auth:set-pin': (input: { pin: string }) => Result<SessionView>
  'auth:lock': () => BootState
  'auth:logout': () => BootState
  'auth:forget-user': (input: { userId: string }) => BootState
  'connectivity:get': () => ConnectivityState

  // Cadastros (API real).
  'customers:search': (input: { q: string }) => Result<Customer[]>
  'customers:create': (input: CustomerCreate) => Result<Customer>
  'customers:get': (input: { id: string }) => Result<Customer>
  /** Tela Clientes: página de 50 por nome, CPF/CNPJ, telefone ou e-mail; `q` vazio lista todos. */
  'customers:list': (input: { q: string; cursor: string | null }) => Result<CustomerPage>
  'customers:update': (input: { id: string; patch: CustomerUpdate }) => Result<Customer>
  /** OS do cliente em todas as filiais que o usuário acessa, mais novas primeiro (RF-35). */
  'customers:history': (input: { customerId: string; cursor: string | null }) => Result<CustomerHistoryPage>
  'contacts:create': (input: { customerId: string; contact: ContactInput }) => Result<Contact>
  'contacts:update': (input: {
    customerId: string
    contactId: string
    patch: ContactUpdate
  }) => Result<Contact>
  'contacts:delete': (input: { customerId: string; contactId: string }) => Result<null>
  /** Setores (centros de custo) de cliente PJ (RF-45, RN-34). */
  'cost-centers:create': (input: { customerId: string; costCenter: CostCenterInput }) => Result<CostCenter>
  'cost-centers:update': (input: {
    customerId: string
    costCenterId: string
    patch: CostCenterUpdate
  }) => Result<CostCenter>
  'equipment:list': (input: { customerId: string }) => Result<Equipment[]>
  'equipment:create': (input: EquipmentCreate) => Result<Equipment>
  'equipment:update': (input: { id: string; patch: EquipmentUpdate }) => Result<Equipment>
  'equipment-types:list': () => Result<EquipmentType[]>

  // OS na bancada-api, com número do bloco do computador (RN-04).
  'orders:list': (input: { branchId: string }) => Result<ServiceOrder[]>
  /** Tela "Todas as OS": uma página de 100, com total sob pedido. Precisa de conexão. */
  'orders:history': (input: OrderHistoryQuery) => Result<OrderHistoryPage>
  /** Equipe da filial para o filtro por técnico; só o dono a vê (vazio para os demais). */
  'orders:technicians': (input: { branchId: string }) => Result<TechnicianOption[]>
  'orders:create': (input: CreateOrderInput) => Result<ServiceOrder>
  'orders:warranty': (input: {
    equipmentId: string
    serialNumber: string | null
  }) => Result<WarrantyInfo | null>
  'numbering:status': () => NumberingStatus
  'search:global': (input: { q: string; branchId: string }) => Result<GlobalSearchResult>
}

/** Eventos (main → renderer). */
export interface IpcEventMap {
  'session:changed': SessionView | null
  'connectivity:changed': ConnectivityState
  /** Uma OS foi criada ou mudou (para atualizar a fila). */
  'orders:changed': null
}

export type InvokeChannel = keyof IpcInvokeMap
export type EventChannel = keyof IpcEventMap
export type InvokeArgs<C extends InvokeChannel> = Parameters<IpcInvokeMap[C]>
export type InvokeResult<C extends InvokeChannel> = ReturnType<IpcInvokeMap[C]>

export const INVOKE_CHANNELS = [
  'auth:bootstrap',
  'auth:login',
  'auth:register-device',
  'auth:cancel-device-setup',
  'auth:unlock',
  'auth:set-pin',
  'auth:lock',
  'auth:logout',
  'auth:forget-user',
  'connectivity:get',
  'customers:search',
  'customers:create',
  'customers:get',
  'customers:list',
  'customers:update',
  'customers:history',
  'contacts:create',
  'contacts:update',
  'contacts:delete',
  'cost-centers:create',
  'cost-centers:update',
  'equipment:list',
  'equipment:create',
  'equipment:update',
  'equipment-types:list',
  'orders:list',
  'orders:history',
  'orders:technicians',
  'orders:create',
  'orders:warranty',
  'numbering:status',
  'search:global'
] as const satisfies readonly InvokeChannel[]

export const EVENT_CHANNELS = [
  'session:changed',
  'connectivity:changed',
  'orders:changed'
] as const satisfies readonly EventChannel[]

/** O que o preload expõe em `window.bancada`. */
export interface BancadaBridge {
  platform: string
  invoke<C extends InvokeChannel>(channel: C, ...args: InvokeArgs<C>): Promise<InvokeResult<C>>
  on<E extends EventChannel>(event: E, listener: (payload: IpcEventMap[E]) => void): () => void
}

/** Problemas locais (gerados pelo app, não pela API). */
export const LOCAL_PROBLEMS = {
  network: {
    status: 0,
    code: 'network_error',
    detail: 'Sem conexão com o servidor. Confira a internet e tente de novo.'
  },
  offlineLogin: {
    status: 0,
    code: 'network_error',
    detail: 'Sem conexão com o servidor. Para entrar sem internet, use o PIN de um usuário deste computador.'
  },
  offlineExpired: {
    status: 0,
    code: 'offline_expired',
    detail:
      'Faz mais de 7 dias que este computador não fala com o servidor. Conecte-se à internet e entre com a senha.'
  },
  sessionExpired: {
    status: 401,
    code: 'session_expired',
    detail: 'Sua sessão neste computador expirou. Entre com a senha.'
  },
  pinLocked: {
    status: 0,
    code: 'pin_locked',
    detail: 'PIN bloqueado depois de 5 tentativas erradas. Entre com a senha.'
  },
  pinFormat: {
    status: 0,
    code: 'pin_format',
    detail: 'O PIN tem de 4 a 6 números.'
  },
  noVault: {
    status: 0,
    code: 'vault_unavailable',
    detail:
      'Este computador não tem um cofre de senhas disponível, então o PIN não pode ser guardado. Entre com a senha.'
  },
  noPendingLogin: {
    status: 0,
    code: 'login_expired',
    detail: 'O login demorou demais. Entre de novo com e-mail e senha.'
  },
  noDevice: {
    status: 0,
    code: 'device_not_registered',
    detail: 'Este computador ainda não foi registrado numa filial. Saia e entre de novo para registrá-lo.'
  },
  invalidId: {
    status: 400,
    code: 'invalid_id',
    detail: 'Este cadastro não foi encontrado. Volte à lista e abra de novo.'
  },
  unexpected: {
    status: 0,
    code: 'unexpected',
    detail: 'Algo deu errado no app. Tente de novo; se continuar, reinicie o Bancada.'
  }
} as const satisfies Record<string, Problem>

export function pinWrong(remaining: number): Problem {
  return {
    status: 0,
    code: 'pin_invalid',
    detail:
      remaining === 1
        ? 'PIN incorreto. Mais uma tentativa errada bloqueia o PIN.'
        : `PIN incorreto. Restam ${remaining} tentativas.`
  }
}
