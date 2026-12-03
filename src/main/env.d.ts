interface ImportMetaEnv {
  /** URL da bancada-api (arquivo .env, prefixo MAIN_VITE_ do electron-vite). */
  readonly MAIN_VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
