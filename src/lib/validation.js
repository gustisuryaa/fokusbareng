export const PASSWORD_MIN_LENGTH = 15
export const NAME_MAX_LENGTH = 60

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmailValid(email) {
  const value = String(email ?? '').trim()
  return value.length <= 100 && EMAIL_PATTERN.test(value)
}

export function isPasswordValid(password, { login = false } = {}) {
  const value = String(password ?? '')
  return [...value].length >= (login ? 6 : PASSWORD_MIN_LENGTH) && !value.includes('\0') && new TextEncoder().encode(value).length <= 72
}

export function isNameValid(name) {
  const length = [...String(name ?? '').trim()].length
  return length >= 1 && length <= NAME_MAX_LENGTH
}
