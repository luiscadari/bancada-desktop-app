import type { BancadaBridge } from '../shared/ipc-contract'

declare global {
  interface Window {
    bancada: BancadaBridge
  }
}
