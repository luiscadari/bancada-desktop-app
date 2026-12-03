import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

/** Cifra do sistema operacional (DPAPI, Keychain, libsecret), injetável para testes. */
export interface Encryptor {
  available(): boolean
  encrypt(plain: string): Promise<Buffer>
  /** `reencrypt`: a chave do SO mudou e o dado deve ser cifrado de novo. */
  decrypt(data: Buffer): Promise<{ text: string; reencrypt: boolean }>
}

/**
 * Encryptor do Electron. No Linux sem chaveiro o safeStorage cai no backend `basic_text`
 * (senha fixa no binário); tratamos isso como indisponível para não dar falsa segurança.
 */
export async function electronEncryptor(): Promise<Encryptor> {
  const { safeStorage } = await import('electron')
  const ready = await safeStorage.isAsyncEncryptionAvailable()
  const weak = process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'
  return {
    available: () => ready && !weak,
    encrypt: (plain) => safeStorage.encryptStringAsync(plain),
    decrypt: async (data) => {
      const r = await safeStorage.decryptStringAsync(data)
      return { text: r.result, reencrypt: r.shouldReEncrypt }
    }
  }
}

/**
 * Um JSON cifrado em disco. Sem cofre disponível, o conteúdo fica só em memória (o app
 * funciona, mas não lembra sessão nem PIN entre execuções). Gravações são serializadas e
 * atômicas (arquivo temporário + rename), com permissão 0600.
 */
export class SecureStore<T> {
  private data: T | undefined
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly file: string,
    private readonly enc: Encryptor,
    private readonly initial: () => T,
    private readonly log: (msg: string) => void = console.warn
  ) {}

  get persistent(): boolean {
    return this.enc.available()
  }

  async read(): Promise<T> {
    if (this.data !== undefined) return this.data
    const loaded = await this.load()
    this.data = loaded?.value ?? this.initial()
    if (loaded?.reencrypt) await this.persist(this.data)
    return this.data
  }

  /** Aplica `fn` sobre uma cópia e grava. Chamadas concorrentes rodam em fila. */
  update(fn: (draft: T) => T | void): Promise<T> {
    const run = async () => {
      const current = structuredClone(await this.read())
      const next = fn(current) ?? current
      await this.persist(next)
      this.data = next
      return next
    }
    const p = this.queue.then(run, run)
    this.queue = p.catch(() => undefined)
    return p
  }

  private async load(): Promise<{ value: T; reencrypt: boolean } | undefined> {
    if (!this.persistent) return undefined
    let raw: Buffer
    try {
      raw = await readFile(this.file)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined
      throw e
    }
    try {
      const { text, reencrypt } = await this.enc.decrypt(raw)
      return { value: JSON.parse(text) as T, reencrypt }
    } catch {
      // Arquivo de outro usuário do SO, chaveiro trocado ou corrompido: guarda e recomeça.
      const aside = `${this.file}.ilegivel-${Date.now()}`
      await rename(this.file, aside).catch(() => undefined)
      this.log(`[secure-store] não foi possível ler ${this.file}; movido para ${aside}`)
      return undefined
    }
  }

  private async persist(value: T): Promise<void> {
    if (!this.persistent) return
    await mkdir(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.tmp`
    await writeFile(tmp, await this.enc.encrypt(JSON.stringify(value)), { mode: 0o600 })
    await rename(tmp, this.file)
  }
}
