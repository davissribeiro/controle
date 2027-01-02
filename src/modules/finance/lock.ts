/**
 * Backwards-compatible Financeiro re-exports backed by the shared core private lock.
 * Both Financeiro -> Investimentos and Notas -> Privadas share the exact same PIN/pattern.
 */
export {
  PRIVATE_LOCK_META_KEY,
  deriveLockHash,
  generateSaltHex,
  getPrivateLockConfig as getInvestmentsLockConfig,
  savePrivateLock as saveInvestmentsLock,
  validateSecret,
  verifyPrivateLock as verifyInvestmentsLock,
  type LockType,
} from '@/core/security/privateLock';
