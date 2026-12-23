// Validasi form akun. Batas kata sandi mengikuti Supabase Auth (minimal 6),
// batas nama mengikuti struktur-data.md (users/{uid}/profile/name 1 sampai 60).
export const PASSWORD_MIN_LENGTH = 6
export const NAME_MAX_LENGTH = 60

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmailValid(email) {
  const value = String(email ?? '').trim()
  return value.length <= 100 && EMAIL_PATTERN.test(value)
}

export function isPasswordValid(password) {
  const value = String(password ?? '')
  return [...value].length >= PASSWORD_MIN_LENGTH && !value.includes('\0') && new TextEncoder().encode(value).length <= 72
}

export function isNameValid(name) {
  const length = [...String(name ?? '').trim()].length
  return length >= 1 && length <= NAME_MAX_LENGTH
}
