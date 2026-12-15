// Galat layanan dengan kode yang sama untuk mock dan Supabase, pesan siap ditampilkan.
export class ServiceError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ServiceError'
    this.code = code
  }
}

export const ERROR_CODES = Object.freeze({
  EMAIL_TAKEN: 'auth/email-already-in-use',
  INVALID_CREDENTIAL: 'auth/invalid-credential',
  RATE_LIMITED: 'rate-limited',
  TOO_MANY_ATTEMPTS: 'auth/too-many-requests',
  INVALID_EMAIL: 'auth/invalid-email',
  NOT_SIGNED_IN: 'auth/not-signed-in',
  INVALID_ARGUMENT: 'invalid-argument',
  NOT_FOUND: 'not-found',
  PERMISSION_DENIED: 'permission-denied',
  ALREADY_EXISTS: 'already-exists',
  NOT_IMPLEMENTED: 'not-implemented',
  // Masuk dengan Google, hanya back-end PHP
  ACCOUNT_EXISTS_OTHER_CREDENTIAL: 'auth/account-exists-with-different-credential',
  USE_GOOGLE: 'auth/use-google',
  INVALID_GOOGLE_TOKEN: 'auth/invalid-google-token',
  GOOGLE_UNAVAILABLE: 'auth/google-unavailable',
})
