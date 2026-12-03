/** Formatação pt-BR. Dinheiro é sempre inteiro em centavos; datas no fuso da filial. */

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatCents(cents: number | null | undefined): string | undefined {
  if (cents === null || cents === undefined) return undefined
  // Intl usa espaço não separável depois de "R$"; o DS escreve "R$ 380,00" com espaço comum.
  return BRL.format(cents / 100).replace(/\u00a0/g, ' ')
}

/** "380", "380,5", "R$ 1.234,56" → centavos. null se vazio; NaN se inválido. */
export function parseMoney(input: string): number | null {
  const s = input.replace(/R\$|\s/g, '')
  if (!s) return null
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(s)) return NaN
  const [int, dec = ''] = s.replace(/\./g, '').split(',')
  return Number(int) * 100 + Number(dec.padEnd(2, '0'))
}

interface Parts {
  y: number
  m: number
  d: number
  h: number
  min: number
}

function partsIn(t: number, timeZone: string): Parts {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
  const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value]))
  return { y: +p.year!, m: +p.month!, d: +p.day!, h: +p.hour!, min: +p.minute! }
}

function dayNumber(p: Parts): number {
  return Date.UTC(p.y, p.m - 1, p.d) / 86_400_000
}

function hourText(p: Parts): string {
  return p.min ? `${p.h}h${String(p.min).padStart(2, '0')}` : `${p.h}h`
}

/** Previsão curta para a fila: "Hoje 17h", "Amanhã 10h30", "Ontem 18h", "26/11". */
export function formatDue(iso: string | null, now: number, timeZone: string): string {
  if (!iso) return 'Sem previsão'
  const t = Date.parse(iso)
  const p = partsIn(t, timeZone)
  const diff = dayNumber(p) - dayNumber(partsIn(now, timeZone))
  if (diff === 0) return `Hoje ${hourText(p)}`
  if (diff === 1) return `Amanhã ${hourText(p)}`
  if (diff === -1) return `Ontem ${hourText(p)}`
  const nowYear = partsIn(now, timeZone).y
  const dm = `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}`
  return p.y === nowYear ? dm : `${dm}/${p.y}`
}

/** "24/11/2026 14:32". */
export function formatDateTime(iso: string, timeZone: string): string {
  const p = partsIn(Date.parse(iso), timeZone)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(p.d)}/${pad(p.m)}/${p.y} ${pad(p.h)}:${pad(p.min)}`
}

/** "24/11/2026". */
export function formatDate(iso: string, timeZone: string): string {
  return formatDateTime(iso, timeZone).slice(0, 10)
}

export function daysSince(iso: string, now: number): number {
  return Math.floor((now - Date.parse(iso)) / 86_400_000)
}

/** Valores de <input type="date"> e <input type="time"> no fuso da filial → ISO. */
export function localToIso(date: string, time: string, timeZone: string): string | null {
  if (!date) return null
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = (time || '18:00').split(':').map(Number)
  if (!y || !m || !d) return null
  // Acha o deslocamento do fuso naquele instante e corrige (duas passadas cobrem horário de verão).
  let guess = Date.UTC(y, m - 1, d, h ?? 18, min ?? 0)
  for (let i = 0; i < 2; i++) {
    const p = partsIn(guess, timeZone)
    const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min)
    guess += Date.UTC(y, m - 1, d, h ?? 18, min ?? 0) - asUtc
  }
  return new Date(guess).toISOString()
}

/** Data (yyyy-mm-dd) daqui a N dias úteis, no fuso da filial, para sugerir a previsão. */
export function businessDaysFrom(now: number, days: number, timeZone: string): string {
  let t = now
  let left = days
  while (left > 0) {
    t += 86_400_000
    const p = partsIn(t, timeZone)
    const wd = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()
    if (wd !== 0 && wd !== 6) left -= 1
  }
  const p = partsIn(t, timeZone)
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
}

/** Só dígitos de CPF/CNPJ/telefone. */
export const onlyDigits = (s: string) => s.replace(/\D/g, '')

/** CPF 000.000.000-00 / CNPJ 00.000.000/0000-00, para exibir. */
export function formatDocument(doc: string | null | undefined): string {
  const d = onlyDigits(doc ?? '')
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return doc ?? ''
}
