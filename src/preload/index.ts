import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { EVENT_CHANNELS, INVOKE_CHANNELS, type BancadaBridge } from '@shared/ipc-contract'

const invokeChannels = new Set<string>(INVOKE_CHANNELS)
const eventChannels = new Set<string>(EVENT_CHANNELS)

// Só os canais do contrato passam pela ponte; o renderer nunca recebe o ipcRenderer inteiro.
const bridge: BancadaBridge = {
  platform: process.platform,
  invoke: (channel, ...args) => {
    if (!invokeChannels.has(channel)) return Promise.reject(new Error(`Canal desconhecido: ${channel}`))
    return ipcRenderer.invoke(channel, ...args)
  },
  on: (event, listener) => {
    if (!eventChannels.has(event)) throw new Error(`Evento desconhecido: ${event}`)
    const handler = (_e: IpcRendererEvent, payload: Parameters<typeof listener>[0]) => listener(payload)
    ipcRenderer.on(event, handler)
    return () => {
      ipcRenderer.removeListener(event, handler)
    }
  }
}

contextBridge.exposeInMainWorld('bancada', bridge)
