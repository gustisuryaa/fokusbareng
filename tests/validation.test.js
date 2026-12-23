import { expect, it } from 'vitest'
import { isEmailValid, isNameValid, isPasswordValid } from '../src/lib/validation'

it('memeriksa karakter Unicode, byte sandi dan panjang email sesuai PHP', () => {
  expect(isPasswordValid('abcdef', { login: true })).toBe(true)
  expect(isPasswordValid('a'.repeat(14))).toBe(false)
  expect(isPasswordValid('a'.repeat(15))).toBe(true)
  expect(isPasswordValid('😃'.repeat(3))).toBe(false)
  expect(isPasswordValid('😃'.repeat(18))).toBe(true)
  expect(isPasswordValid('😃'.repeat(19))).toBe(false)
  expect(isPasswordValid('abcdef\0')).toBe(false)
  expect(isNameValid('😃'.repeat(60))).toBe(true)
  expect(isEmailValid('a'.repeat(50) + '@' + 'b'.repeat(45) + '.com')).toBe(true)
  expect(isEmailValid('a'.repeat(50) + '@' + 'b'.repeat(46) + '.com')).toBe(false)
})
