import { getMeta, setMeta } from '@/core/storage/db';
import type { PrivateLockConfig } from '@/core/types/entities';

export type LockType = 'pin' | 'pattern';

/**
 * Shared metadata key reused across Financeiro -> Investimentos and Notas -> Privadas.
 * Kept as 'investments_lock' for 100% backwards compatibility with existing user locks.
 */
export const PRIVATE_LOCK_META_KEY = 'investments_lock';
const PBKDF2_ITERATIONS = 100_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

/**
 * Derives a salted cryptographic hash using Web Crypto PBKDF2-HMAC-SHA256.
 * Falls back to SHA-256 if PBKDF2 is unavailable in a restricted runtime.
 */
export async function deriveLockHash(
  secret: string,
  saltHex: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined;

  if (subtle) {
    try {
      const baseKey = await subtle.importKey(
        'raw',
        encoder.encode(secret),
        'PBKDF2',
        false,
        ['deriveBits'],
      );
      const saltBytes = hexToBytes(saltHex);
      const bits = await subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBytes.buffer as ArrayBuffer,
          iterations: PBKDF2_ITERATIONS,
          hash: 'SHA-256',
        },
        baseKey,
        256,
      );
      return `pbkdf2:${bytesToHex(new Uint8Array(bits))}`;
    } catch {
      const digest = await subtle.digest(
        'SHA-256',
        encoder.encode(`${saltHex}:${secret}`),
      );
      return `sha256:${bytesToHex(new Uint8Array(digest))}`;
    }
  }

  // Deterministic fallback only for non-WebCrypto environments
  let h1 = 0xdeadbeef ^ saltHex.length;
  let h2 = 0x41c6ce57 ^ secret.length;
  const combined = `${saltHex}:${secret}`;
  for (let i = 0; i < combined.length; i++) {
    const ch = combined.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `fb:${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function validateSecret(type: LockType, secret: string): string | null {
  if (type === 'pin') {
    if (!/^\d{4,8}$/.test(secret)) {
      return 'O PIN deve conter entre 4 e 8 números.';
    }
    return null;
  }
  const points = secret.split('-').filter(Boolean);
  if (points.length < 4) {
    return 'Conecte pelo menos 4 pontos para criar um padrão.';
  }
  if (new Set(points).size !== points.length) {
    return 'Cada ponto do padrão só pode ser usado uma vez.';
  }
  return null;
}

export async function getPrivateLockConfig(): Promise<PrivateLockConfig | null> {
  return getMeta<PrivateLockConfig>(PRIVATE_LOCK_META_KEY);
}

export async function savePrivateLock(
  type: LockType,
  secret: string,
): Promise<PrivateLockConfig> {
  const validationError = validateSecret(type, secret);
  if (validationError) {
    throw new Error(validationError);
  }
  const salt = generateSaltHex(16);
  const hash = await deriveLockHash(secret, salt);
  const config: PrivateLockConfig = {
    type,
    hash,
    salt,
    updatedAt: new Date().toISOString(),
  };
  await setMeta<PrivateLockConfig>(PRIVATE_LOCK_META_KEY, config);
  return config;
}

export async function verifyPrivateLock(
  config: PrivateLockConfig,
  attempt: string,
): Promise<boolean> {
  const computed = await deriveLockHash(attempt, config.salt);
  if (computed.length !== config.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ config.hash.charCodeAt(i);
  }
  return diff === 0;
}
