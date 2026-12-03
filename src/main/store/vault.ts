import type { components } from '@shared/api-types'
import type { DevicePlatform } from '../auth/device'

export type ApiMe = components['schemas']['Me']

/** Hash scrypt do PIN e contador de erros seguidos (bloqueia em 5). */
export interface StoredPin {
  salt: string
  hash: string
  failures: number
}

/** Usuário que já entrou neste computador. */
export interface StoredUser {
  id: string
  name: string
  email: string
  /** Token de renovação atual (rotaciona a cada uso). null = precisa entrar com senha. */
  refreshToken: string | null
  refreshExpiresAt: string | null
  /** /v1/me do último contato, usado na sessão offline. */
  me: ApiMe
  lastOnlineAt: string
  pin: StoredPin | null
}

/** Bloco de números de OS reservado para este computador (RN-04). */
export interface StoredNumberBlock {
  id: string
  branchId: string
  osPrefix: string
  rangeStart: number
  rangeEnd: number
  /** Próximo número a usar dentro do bloco. */
  next: number
}

export interface VaultData {
  version: 1
  /** UUIDv7 gerado na primeira execução; vira o id do dispositivo na API. */
  deviceId: string
  /** Preenchido depois que o dispositivo é registrado numa filial. */
  device: { branchId: string; name: string; platform: DevicePlatform } | null
  users: StoredUser[]
  /** Usuário com sessão aberta ao fechar o app (null depois de "Trocar usuário"). */
  activeUserId: string | null
  numberBlocks: StoredNumberBlock[]
  /** Último número provisório usado offline sem bloco (UC-01, 7a). */
  provisionalSeq: number
}

export function emptyVault(deviceId: string): VaultData {
  return {
    version: 1,
    deviceId,
    device: null,
    users: [],
    activeUserId: null,
    numberBlocks: [],
    provisionalSeq: 0
  }
}
