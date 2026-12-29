// Locks a file with a passphrase: PBKDF2-SHA256 makes the key, AES-256-GCM encrypts and proves nothing was altered.
// Web Crypto is the same in Node and in the phone's web view, so one file serves both.
const MARK = [0x47, 0x42, 0x4b, 0x31] // "GBK1"
const ROUNDS = 600_000, HEAD = 36
export const MIN_PASS = 8
export class WrongPassphrase extends Error { constructor() { super('That passphrase does not open this file') } }

async function keyOf(pass: string, salt: Uint8Array<ArrayBuffer>, rounds: number, use: 'encrypt' | 'decrypt') {
  // Spaces at the ends and different ways of writing the same letter should not lock anyone out.
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, raw, { name: 'AES-GCM', length: 256 }, false, [use])
}
export const isLocked = (b: Uint8Array) => b.length > HEAD + 16 && MARK.every((x, i) => b[i] === x)
/** Layout: mark (4), rounds (4), salt (16), nonce (12), then the encrypted bytes. The first 36 bytes are covered by the check too. */
export async function lock(bytes: Uint8Array, pass: string, rounds = ROUNDS): Promise<Uint8Array> {
  if ([...pass.normalize('NFKC').trim()].length < MIN_PASS) throw new Error(`Use at least ${MIN_PASS} characters for the passphrase`)
  const head = new Uint8Array(HEAD); head.set(MARK); new DataView(head.buffer).setUint32(4, rounds); crypto.getRandomValues(head.subarray(8))
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: head.slice(24, 36), additionalData: head }, await keyOf(pass, head.slice(8, 24), rounds, 'encrypt'), new Uint8Array(bytes))
  const out = new Uint8Array(HEAD + body.byteLength); out.set(head); out.set(new Uint8Array(body), HEAD); return out
}
export async function unlock(bytes: Uint8Array, pass: string): Promise<Uint8Array> {
  const all = new Uint8Array(bytes), head = all.slice(0, HEAD), rounds = new DataView(head.buffer).getUint32(4)
  // A made-up count could otherwise keep the phone busy for hours.
  if (!isLocked(all) || rounds < 1000 || rounds > 5_000_000) throw new Error('That file is damaged')
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: head.slice(24, 36), additionalData: head }, await keyOf(pass, head.slice(8, 24), rounds, 'decrypt'), all.slice(HEAD))) } catch { throw new WrongPassphrase() }
}
/** Twelve letters and digits that are hard to mix up when read out: about 59 bits. */
export function makePassphrase(): string {
  const set = 'abcdefghjkmnpqrstuvwxyz23456789', out: string[] = []
  while (out.length < 12) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && out.length < 12) out.push(set[b % 31])
  return [out.slice(0, 4), out.slice(4, 8), out.slice(8)].map(x => x.join('')).join('-')
}
