import { BrowserWindow, ipcMain } from 'electron'
import {
  INVOKE_CHANNELS,
  type EventChannel,
  type InvokeArgs,
  type InvokeChannel,
  type InvokeResult,
  type IpcEventMap
} from '@shared/ipc-contract'

export type IpcHandlers = {
  [C in InvokeChannel]: (...args: InvokeArgs<C>) => Promise<InvokeResult<C>> | InvokeResult<C>
}

/**
 * Registra os handlers de todos os canais do contrato. Só o renderer do próprio app pode
 * chamar (`isTrusted` confere a URL do frame que enviou).
 */
export function registerIpc(handlers: IpcHandlers, isTrusted: (url: string) => boolean): void {
  for (const channel of INVOKE_CHANNELS) {
    const handler = handlers[channel] as (...args: unknown[]) => unknown
    ipcMain.handle(channel, async (event, ...args: unknown[]) => {
      const url = event.senderFrame?.url ?? ''
      if (!isTrusted(url)) throw new Error(`IPC recusado de ${url || 'origem desconhecida'}`)
      return handler(...args)
    })
  }
}

/** Envia um evento para todas as janelas do app. */
export function broadcast<E extends EventChannel>(event: E, payload: IpcEventMap[E]): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(event, payload)
  }
}
