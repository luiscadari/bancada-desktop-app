import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, net, shell } from 'electron'
import { uuidv7 } from '@shared/ids'
import { createApiClient, DEFAULT_API_URL, type FetchFn } from './api/client'
import { SessionManager } from './api/session'
import { AuthService } from './auth/auth-service'
import { platformOf } from './auth/device'
import { ConnectivityMonitor } from './connectivity'
import { createHandlers } from './handlers'
import { broadcast, registerIpc } from './ipc'
import { Numbering } from './numbering'
import { OrdersService } from './orders'
import { RegistryService } from './registry'
import { electronEncryptor, SecureStore } from './store/secure-store'
import { emptyVault, type VaultData } from './store/vault'
import icon from '../../resources/icon.png?asset'

// Rolagem suave da roda do mouse, que o Chromium deixa desligada em parte das distros Linux.
app.commandLine.appendSwitch('enable-smooth-scrolling')

const devUrl = !app.isPackaged ? process.env['ELECTRON_RENDERER_URL'] : undefined
const rendererFile = join(__dirname, '../renderer/index.html')

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1280,
    minHeight: 720,
    show: false,
    title: 'Bancada',
    // Linux/Windows: ícone da janela, usado pelo painel/barra de tarefas (o macOS usa o do bundle).
    ...(process.platform !== 'darwin' ? { icon } : {}),
    backgroundColor: '#f6f5f2',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false
    }
  })

  win.once('ready-to-show', () => win.show())

  // Links externos abrem no navegador do sistema; o app nunca navega para fora.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault()
  })

  if (!app.isPackaged) {
    // Em desenvolvimento, avisos e erros do renderer aparecem no terminal.
    win.webContents.on('console-message', (e) => {
      if (e.level === 'warning' || e.level === 'error') console.log(`[renderer:${e.level}] ${e.message}`)
    })
  }

  if (devUrl) void win.loadURL(devUrl)
  else void win.loadFile(rendererFile)
  return win
}

/** Só o renderer do próprio app fala com o main. */
function isTrustedSender(url: string): boolean {
  if (devUrl) return url.startsWith(new URL(devUrl).origin)
  return url.split('#')[0] === pathToFileURL(rendererFile).href
}

async function start(): Promise<void> {
  const baseUrl = (import.meta.env.MAIN_VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, '')
  // net.fetch usa a pilha de rede do Chromium (proxy do sistema, certificados do SO).
  const fetchImpl: FetchFn = (req) => net.fetch(req)
  const client = createApiClient(baseUrl, fetchImpl)

  const vault = new SecureStore<VaultData>(
    join(app.getPath('userData'), 'cofre.bin'),
    await electronEncryptor(),
    () => emptyVault(uuidv7())
  )
  if (!vault.persistent) {
    console.warn('[bancada] cofre do sistema indisponível: sessão e PIN ficam só em memória')
  }

  const connectivity = new ConnectivityMonitor({ baseUrl, fetch: fetchImpl, osOnline: () => net.isOnline() })
  const sessions = new SessionManager({ client, vault, onNetwork: (ok) => connectivity.report(ok) })
  const auth = new AuthService({ client, vault, sessions, platform: platformOf(process.platform) })

  sessions.onChange(() => {
    void auth.view().then((view) => broadcast('session:changed', view))
  })
  connectivity.onChange((state) => {
    broadcast('connectivity:changed', state)
    if (state.online) void sessions.tryGoOnline()
  })

  const registry = new RegistryService(client, sessions)
  const numbering = new Numbering({ client, sessions, vault })
  const orders = new OrdersService({
    client,
    numbering,
    registry,
    sessions,
    vault,
    onChanged: () => broadcast('orders:changed', null)
  })

  // Com sessão online, garante um bloco de números para abrir OS sem internet depois.
  sessions.onChange((s) => {
    if (s?.mode !== 'online') return
    void numbering.status().then((st) => {
      if (st.remaining < 10) void numbering.reserve()
    })
  })

  registerIpc(
    createHandlers({ auth, sessions, connectivity, vault, registry, orders, numbering }),
    isTrustedSender
  )
  connectivity.start()
  createWindow()
}

app.whenReady().then(start, (e) => {
  console.error(e)
  app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
