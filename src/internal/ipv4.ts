import type { IPv4Addr } from '../types.ts'

// --- Constants & lookup tables ---

// Prebuilt "a.b" strings for all 16-bit values, indexed by (hi_octet << 8 | lo_octet)
const PAIR_CACHE: string[] = new Array(65536)
for (let i = 0; i < 65536; i++) PAIR_CACHE[i] = String((i >>> 8) & 0xFF) + '.' + String(i & 0xFF)

// Same as PAIR_CACHE but with trailing dot for concatenation in ipv4ToString
const PAIR_DOT_CACHE: string[] = new Array(65536)
for (let i = 0; i < 65536; i++) PAIR_DOT_CACHE[i] = PAIR_CACHE[i]! + '.'

// Subnet masks for prefix lengths 0..32
const maskV4LUT = new Uint32Array(33)
for (let i = 1; i <= 32; i++) maskV4LUT[i] = (0xFFFFFFFF << (32 - i)) >>> 0
export { maskV4LUT }

// Character classification table: maps charCode to digit value (0-9), dot (0xFE), or invalid (0xFF)
const V4_CHAR = new Uint8Array(128)
V4_CHAR.fill(0xFF)
for (let i = 0; i < 10; i++) V4_CHAR[48 + i] = i
V4_CHAR[46] = 0xFE

// --- Non-exported helpers ---

function parseAutoInt(s: string, start: number, end: number): number {
  if (start >= end) return -1
  const c0 = s.charCodeAt(start)
  if (c0 === 48 && end - start > 1) {
    const c1 = s.charCodeAt(start + 1) | 0x20
    if (c1 === 0x78) {
      let v = 0
      for (let i = start + 2; i < end; i++) {
        const ch = s.charCodeAt(i) | 0x20
        if (ch >= 48 && ch <= 57) v = v * 16 + (ch - 48)
        else if (ch >= 97 && ch <= 102) v = v * 16 + (ch - 87)
        else return -1
      }
      return v
    }
    let v = 0
    for (let i = start; i < end; i++) {
      const ch = s.charCodeAt(i)
      if (ch < 48 || ch > 55) return -1
      v = (v << 3) + (ch - 48)
    }
    return v
  }
  let v = 0
  for (let i = start; i < end; i++) {
    const ch = s.charCodeAt(i)
    if (ch < 48 || ch > 57) return -1
    v = v * 10 + (ch - 48)
  }
  return v
}

// --- Exports ---

/**
 * Parses a strict dotted-decimal IPv4 string into a raw uint32.
 * @param s - Source string
 * @param start - Start index within the string
 * @param end - End index (exclusive) within the string
 * @returns The packed uint32 IP address, or -1 if invalid
 */
export function parseIPv4Raw(s: string, start: number, end: number): number {
  const len = end - start
  if (len < 7 || len > 15) return -1

  let ip = 0
  let octet = 0
  let oStart = start
  let dot = 0

  for (let i = start; i < end; i++) {
    const ch = s.charCodeAt(i)
    if (ch >= 128) return -1
    const v = V4_CHAR[ch]!
    if (v <= 9) {
      octet = (octet * 10 + v) | 0
    } else if (v === 0xFE) {
      const dLen = i - oStart
      if (dLen === 0 || dLen > 3 || octet > 255) return -1
      if (dLen > 1 && s.charCodeAt(oStart) === 48) return -1
      ip = ip | (octet << (24 - (dot << 3)))
      octet = 0
      oStart = i + 1
      if (++dot > 3) return -1
    } else {
      return -1
    }
  }

  const dLen = end - oStart
  if (dot !== 3 || dLen === 0 || dLen > 3 || octet > 255) return -1
  if (dLen > 1 && s.charCodeAt(oStart) === 48) return -1
  return (ip | octet) >>> 0
}

/**
 * Parses a strict dotted-decimal IPv4 string into an IPv4Addr.
 * @param s - The IPv4 string (e.g. "192.168.1.1")
 * @param end - Optional end index for parsing a substring
 * @returns The parsed address, or null if invalid
 */
export function parseIPv4(s: string, end?: number): IPv4Addr | null {
  const ip = parseIPv4Raw(s, 0, end !== undefined ? end : s.length)
  return ip !== -1 ? { ip, kind: 4 } : null
}

/**
 * Checks whether a string is a valid strict dotted-decimal IPv4 address.
 * @param s - The string to validate
 * @returns True if the string is a valid IPv4 address
 */
export function isIPv4(s: string): boolean {
  return parseIPv4Raw(s, 0, s.length) !== -1
}

/**
 * Parses an IPv4 string with relaxed rules: hex (0x), octal (0), and
 * classful shorthand (e.g. "10.1" = "10.0.0.1") are accepted.
 * @param s - The IPv4 string in any accepted notation
 * @returns The parsed address, or null if invalid
 */
export function parseIPv4Loose(s: string): IPv4Addr | null {
  const len = s.length
  if (len === 0) return null

  const dot1 = s.indexOf('.')
  if (dot1 === -1) {
    const v = parseAutoInt(s, 0, len)
    if (v < 0 || v > 0xFFFFFFFF) return null
    return { ip: v >>> 0, kind: 4 }
  }

  const dot2 = s.indexOf('.', dot1 + 1)
  if (dot2 === -1) {
    const a = parseAutoInt(s, 0, dot1)
    const b = parseAutoInt(s, dot1 + 1, len)
    if (a < 0 || a > 255 || b < 0 || b > 0xFFFFFF) return null
    return { ip: ((a << 24) | (b & 0xFFFFFF)) >>> 0, kind: 4 }
  }

  const dot3 = s.indexOf('.', dot2 + 1)
  if (dot3 === -1) {
    const a = parseAutoInt(s, 0, dot1)
    const b = parseAutoInt(s, dot1 + 1, dot2)
    const c = parseAutoInt(s, dot2 + 1, len)
    if (a < 0 || a > 255 || b < 0 || b > 255 || c < 0 || c > 0xFFFF) return null
    return { ip: ((a << 24) | (b << 16) | (c & 0xFFFF)) >>> 0, kind: 4 }
  }

  if (s.indexOf('.', dot3 + 1) !== -1) return null

  const a = parseAutoInt(s, 0, dot1)
  const b = parseAutoInt(s, dot1 + 1, dot2)
  const c = parseAutoInt(s, dot2 + 1, dot3)
  const d = parseAutoInt(s, dot3 + 1, len)
  if (a < 0 || a > 255 || b < 0 || b > 255 || c < 0 || c > 255 || d < 0 || d > 255) return null
  return { ip: ((a << 24) | (b << 16) | (c << 8) | d) >>> 0, kind: 4 }
}

/**
 * Extracts the four octets of a packed uint32 IPv4 address.
 * @param ip - Packed uint32 IP address
 * @returns Tuple of four octets [a, b, c, d]
 */
export function ipv4ToOctets(ip: number): [number, number, number, number] {
  return [ip >>> 24, (ip >>> 16) & 0xFF, (ip >>> 8) & 0xFF, ip & 0xFF]
}

/**
 * Converts a packed uint32 IPv4 address to dotted-decimal string.
 * @param ip - Packed uint32 IP address
 * @returns Dotted-decimal string (e.g. "192.168.1.1")
 */
export function ipv4ToString(ip: number): string {
  return PAIR_DOT_CACHE[ip >>> 16]! + PAIR_CACHE[ip & 0xFFFF]!
}
