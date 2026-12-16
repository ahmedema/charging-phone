/**
 * Restricts a phone string to digits only and at most 10 characters.
 */
export const sanitizePhoneInput = (value) => {
  return String(value ?? '').replace(/\D/g, '').slice(0, 10)
}

/**
 * Validates that a phone number consists of exactly 10 digits.
 * When `required` is false, an empty string is considered valid.
 */
export const isValidPhone = (value, required = false) => {
  const cleaned = String(value ?? '').trim()
  if (!cleaned) return !required
  return /^\d{10}$/.test(cleaned)
}

/**
 * Returns an Arabic validation error message if the phone number is invalid,
 * or an empty string when valid.
 */
export const getPhoneError = (value, required = false) => {
  const cleaned = String(value ?? '').trim()
  if (!cleaned) {
    return required ? 'يرجى إدخال رقم الجوال (10 أرقام)' : ''
  }
  if (!/^\d{10}$/.test(cleaned)) {
    return `رقم الجوال يجب أن يتكون من 10 أرقام فقط (${cleaned.length}/10)`
  }
  return ''
}
