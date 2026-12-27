/** Digits only, UPC-A padded to EAN-13. Null when the length or check digit is wrong. */
export function normaliseBarcode(raw: string): string | null {
  let code = raw.replace(/[\s-]/g, '')
  if (!/^\d+$/.test(code)) return null
  if (code.length === 12) code = '0' + code
  if (code.length !== 13 && code.length !== 8) return null
  const digits = [...code].map(Number)
  const check = digits.pop()!
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check ? code : null
}
