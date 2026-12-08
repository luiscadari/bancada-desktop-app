# bancada-desktop-app

App desktop do Bancada (balcão e bancada), em Electron + React + TypeScript, com Tailwind CSS sobre os tokens do design system (`../docs/Bancada design system`).

## Rodar

```sh
npm install
cp .env.example .env   # MAIN_VITE_API_URL aponta para a bancada-api
npm run dev            # Electron com HMR
```

A API precisa estar no ar (`docker compose up -d` em `../bancada-api`). Para ter um usuário, crie uma conta com `POST /v1/auth/signup`. Na primeira vez, o app pede a filial e o nome deste computador.

| Script              | O que faz                                                                      |
| ------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`       | App em desenvolvimento                                                         |
| `npm run build`     | Typecheck + build de produção em `out/`                                        |
| `npm test`          | Vitest (processo principal em Node, renderer em jsdom)                         |
| `npm run typecheck` | `tsc` do processo principal/preload e do renderer                              |
| `npm run lint`      | ESLint                                                                         |
| `npm run gen:api`   | Regera `src/shared/api-types.ts` a partir de `../bancada-api/api/openapi.yaml` |

Em desenvolvimento, `#/dev/componentes` mostra os componentes do design system nos dois temas.

## Como está montado

- **O renderer não fala HTTP.** Ele chama `window.bancada.invoke(canal, …)` e o processo principal responde com `Result<T>` (`src/shared/ipc-contract.ts`). Tokens e senhas nunca chegam ao renderer.
- **Sessão (ADR-07).** O access token fica só em memória, no processo principal. O refresh token rotaciona a cada uso e a renovação é single-flight, porque a API revoga a família inteira se um token velho reaparecer. Sem servidor, a sessão abre com o `/v1/me` em cache por até 7 dias desde o último contato.
- **Cofre.** Os refresh tokens, o `/me` em cache, o hash do PIN (scrypt), o dispositivo e os blocos de números ficam num JSON cifrado com `safeStorage` em `userData/cofre.bin`. Sem chaveiro no sistema (Linux com `basic_text`), nada é gravado em disco e o PIN fica indisponível.
- **Primeiro login.** O app entra sem dispositivo, lê `/v1/me`, você escolhe a filial e o nome do computador, e ele entra de novo com o dispositivo. A senha só fica em memória durante esse passo, por até 10 minutos.
- **PIN.** O PIN tem de 4 a 6 dígitos e serve para a troca rápida no balcão (Ctrl L). Depois de 5 erros seguidos, é apagado e o usuário precisa da senha.
- **Numeração da OS (RN-04).** O app reserva blocos de 50 números com `POST /v1/devices/{id}/number-blocks` e consome localmente. Quando sobram menos de 10, reserva outro bloco. Sem bloco e sem internet, usa um número provisório `PROV-…` (UC-01, 7a).

## Rotas da API

| Uso                                         | Origem                                                        |
| ------------------------------------------- | ------------------------------------------------------------- |
| Login, refresh, logout, `/me`, dispositivo  | API real                                                      |
| Bloco de números da OS                      | API real                                                      |
| Clientes, equipamentos, tipos e checklists  | API real                                                      |
| OS (fila, abertura, retorno e aviso de garantia) e busca de OS | API real (`/v1/service-orders`, `/v1/equipment/{id}/history`) |

`src/main/orders-map.ts` converte a OS da API no `ServiceOrder` de `src/shared/domain.ts`. A listagem da API não traz telefone, equipamento nem nome do técnico: `orders.ts` busca nos cadastros, com cache de 5 minutos (nome de técnico só para o dono, que pode ler `/v1/users`). A fila traz só OS abertas e, sem internet, mostra a última carregada. Abrir OS exige internet: o número sai do bloco do computador e o reenvio usa o mesmo número, mas ainda não há fila de envio offline.

## Atalhos

| Atalho          | Onde     | O que faz                                                                      |
| --------------- | -------- | ------------------------------------------------------------------------------ |
| Ctrl K          | App      | Busca global (OS, clientes, equipamentos). Enter com o número exato abre a OS. |
| F2              | App      | Abrir OS                                                                       |
| Ctrl L          | App      | Trocar usuário (PIN)                                                           |
| Ctrl Enter      | Abrir OS | Continuar / abrir a OS                                                         |
| ↑ ↓, Enter, Esc | Fila     | Mover, abrir e fechar o painel da OS                                           |

## Estrutura

- `src/main`: processo principal. `api/` (cliente openapi-fetch e sessão), `auth/` (login, dispositivo, PIN, janela offline), `store/` (cofre), `registry.ts`, `numbering.ts`, `orders.ts`, `orders-map.ts`, `connectivity.ts`, `ipc.ts`.
- `src/preload`: ponte `window.bancada`, só com os canais do contrato.
- `src/shared`: contrato IPC, tipos de domínio, status da OS, UUIDv7 e tipos gerados da API.
- `src/renderer/src/ds`: componentes do design system em TSX + Tailwind, com a mesma API do `components/index.d.ts` do DS, e mais campos, Dialog, Menu e Notice.
- `src/renderer/src/features`: `auth` (login, registro do computador, PIN), `shell` (barras, busca, filial), `queue` (fila e painel), `open-os` (os 4 passos e o comprovante).
- `src/renderer/src/styles`: `tokens.css` (cópia do DS, não editar à mão) e `app.css` (Tailwind mapeado nos tokens).
