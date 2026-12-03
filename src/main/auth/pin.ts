import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto'
import type { StoredPin } from '../store/vault'

export const PIN_RE = /^\d{4,6}$/
export const MAX_PIN_FAILURES = 5

// N=2^15, r=8: ~32 MB e algumas dezenas de ms por tentativa. O PIN tem poucas combinações,
// então o que protege de verdade é o arquivo cifrado pelo SO e o bloqueio após 5 erros.
const PARAMS: ScryptOptions = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const KEYLEN = 32

function scrypt(pin: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(pin, salt, KEYLEN, PARAMS, (err, key) => (err ? reject(err) : resolve(key)))
  )
}

export async function hashPin(pin: string): Promise<StoredPin> {
  const salt = randomBytes(16)
  const hash = await scrypt(pin, salt)
  return { salt: salt.toString('base64'), hash: hash.toString('base64'), failures: 0 }
}

export async function verifyPin(pin: string, stored: StoredPin): Promise<boolean> {
  const expected = Buffer.from(stored.hash, 'base64')
  const actual = await scrypt(pin, Buffer.from(stored.salt, 'base64'))
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
