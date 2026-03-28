import type { IPv6Addr } from '../types.ts'
import { parseIPv4Raw } from './ipv4.ts'

// --- Constants & lookup tables ---

// Hex digit lookup: maps charCode to nibble value (0-15), or 0xFF for non-hex
const HEX = new Uint8Array(256)
HEX.fill(0xFF)
for (let i = 0; i < 10; i++) HEX[0x30 + i] = i
for (let i = 0; i < 6; i++) { HEX[0x41 + i] = 10 + i; HEX[0x61 + i] = 10 + i }

// Hex string tables for all 16-bit values, used by toString functions
const HEX4_CACHE: string[] = new Array(65536)
for (let i = 0; i < 65536; i++) HEX4_CACHE[i] = i.toString(16)

const HEX4_COLON: string[] = new Array(65536)
for (let i = 0; i < 65536; i++) HEX4_COLON[i] = HEX4_CACHE[i]! + ':'

const HEX4PAD_CACHE: string[] = new Array(65536)
for (let i = 0; i < 65536; i++) HEX4PAD_CACHE[i] = i.toString(16).padStart(4, '0')

const HEX4PAD_COLON: string[] = new Array(65536)
for (let i = 0; i < 65536; i++) HEX4PAD_COLON[i] = HEX4PAD_CACHE[i]! + ':'

// --- Mutable state ---

// Zone IDs stored separately to keep IPv6Addr object property count minimal
const _zoneIds = new WeakMap<IPv6Addr, string>()

// Scratch buffer for group accumulation during parsing
const _parts = new Uint16Array(8)

// Scratch buffer for toString compression path
const _toStrParts = new Uint16Array(8)

// Shared parse result buffer written by parseIPv6Raw: [w0, w1, w2, w3]
export const ipv6RawBuf = new Uint32Array(4)
let _rawZS = -1
let _rawEnd = 0

// --- Non-exported helpers ---

function _parseIPv6(s: string, end: number): IPv6Addr | null {
  if (!parseIPv6Raw(s, end)) return null
  const addr: IPv6Addr = {
    w0: ipv6RawBuf[0]!,
    w1: ipv6RawBuf[1]!,
    w2: ipv6RawBuf[2]!,
    w3: ipv6RawBuf[3]!,
    kind: 6,
  }
  if (_rawZS !== -1) _zoneIds.set(addr, s.slice(_rawZS, _rawEnd))
  return addr
}

function _ipv6FullStr(addr: IPv6Addr, colonLut: string[], lastLut: string[]): string {
  const w0 = addr.w0, w1 = addr.w1, w2 = addr.w2, w3 = addr.w3
  let s = colonLut[(w0 >>> 16) & 0xFFFF]! + colonLut[w0 & 0xFFFF]! +
          colonLut[(w1 >>> 16) & 0xFFFF]! + colonLut[w1 & 0xFFFF]! +
          colonLut[(w2 >>> 16) & 0xFFFF]! + colonLut[w2 & 0xFFFF]! +
          colonLut[(w3 >>> 16) & 0xFFFF]! + lastLut[w3 & 0xFFFF]!
  const z = _zoneIds.get(addr)
  if (z) s += '%' + z
  return s
}

// --- Exports ---

/**
 * Retrieves the zone ID (e.g. "eth0") associated with a parsed IPv6 address.
 * @param addr - The IPv6 address
 * @returns The zone ID string, or empty string if none
 */
export function ipv6GetZoneId(addr: IPv6Addr): string {
  return _zoneIds.get(addr) ?? ''
}

/**
 * Parses an IPv6 string into raw uint32 words written to {@link ipv6RawBuf}.
 * @param s - Source string
 * @param end - End index (exclusive) within the string
 * @returns True if valid, with results in ipv6RawBuf[0..3]
 */
export function parseIPv6Raw(s: string, end: number): boolean {
  if (end < 2 || end > 70) return false

  let zoneStart = -1
  let bodyEnd = end

  for (let i = end - 1; i >= 0; i--) {
    const ch = s.charCodeAt(i)
    if (ch === 37) {
      if (i === end - 1) return false
      zoneStart = i + 1
      bodyEnd = i
      break
    }
    if (ch === 58) break
  }

  const c0 = s.charCodeAt(0)
  if (c0 === 58) {
    if (bodyEnd < 2 || s.charCodeAt(1) !== 58) return false
  }

  const parts = _parts
  let pIdx = 0
  let dcPart = -1

  let pos = 0
  if (c0 === 58) {
    pos = 2
    dcPart = 0
  }

  let gVal = 0
  let gLen = 0

  while (pos < bodyEnd) {
    const ch = s.charCodeAt(pos)

    if (ch === 58) {
      if (gLen > 0) {
        if (pIdx >= 8) return false
        parts[pIdx++] = gVal
        gVal = 0
        gLen = 0
        if (pos + 1 < bodyEnd && s.charCodeAt(pos + 1) === 58) {
          if (dcPart !== -1) return false
          dcPart = pIdx
          pos += 2
          continue
        }
      } else {
        return false
      }
      pos++
      continue
    }

    if (ch === 46) {
      const v4Start = pos - gLen
      const packed = parseIPv4Raw(s, v4Start, bodyEnd)
      if (packed === -1) return false
      if (pIdx >= 7) return false
      parts[pIdx++] = (packed >>> 16) & 0xFFFF
      parts[pIdx++] = packed & 0xFFFF
      gVal = 0
      gLen = 0
      pos = bodyEnd
      continue
    }

    if (ch >= 128) return false
    const nibble = HEX[ch]!
    if (nibble === 0xFF) return false
    gVal = (gVal << 4) | nibble
    if (++gLen > 4) return false
    pos++
  }

  if (gLen > 0) {
    if (pIdx >= 8) return false
    parts[pIdx++] = gVal
  } else if (bodyEnd > 0 && s.charCodeAt(bodyEnd - 1) === 58 && !(bodyEnd >= 2 && s.charCodeAt(bodyEnd - 2) === 58)) {
    return false
  }

  if (dcPart !== -1) {
    if (pIdx > 7) return false
    const zeros = 8 - pIdx
    if (zeros <= 0) return false
    for (let j = pIdx - 1; j >= dcPart; j--) parts[j + zeros] = parts[j]!
    for (let j = dcPart; j < dcPart + zeros; j++) parts[j] = 0
    pIdx = 8
  }

  if (pIdx !== 8) return false

  ipv6RawBuf[0] = ((parts[0]! << 16) | parts[1]!) >>> 0
  ipv6RawBuf[1] = ((parts[2]! << 16) | parts[3]!) >>> 0
  ipv6RawBuf[2] = ((parts[4]! << 16) | parts[5]!) >>> 0
  ipv6RawBuf[3] = ((parts[6]! << 16) | parts[7]!) >>> 0
  _rawZS = zoneStart
  _rawEnd = end
  return true
}

/**
 * Parses an IPv6 string into an IPv6Addr. Supports :: compression,
 * embedded IPv4 suffixes, and zone IDs (e.g. "fe80::1%eth0").
 * @param s - The IPv6 string
 * @param end - Optional end index for parsing a substring
 * @returns The parsed address, or null if invalid
 */
export function parseIPv6(s: string, end?: number): IPv6Addr | null {
  return _parseIPv6(s, end !== undefined ? end : s.length)
}

/**
 * Checks whether a string is a valid IPv6 address.
 * @param s - The string to validate
 * @returns True if the string is a valid IPv6 address
 */
export function isIPv6(s: string): boolean {
  return parseIPv6Raw(s, s.length)
}

/**
 * Checks whether an IPv6 address is an IPv4-mapped address (::ffff:0:0/96).
 * @param addr - The IPv6 address
 * @returns True if the address is IPv4-mapped
 */
export function isIPv4Mapped(addr: IPv6Addr): boolean {
  return addr.w0 === 0 && addr.w1 === 0 && addr.w2 === 0x0000FFFF
}

/**
 * Expands an IPv6 address into eight 16-bit words.
 * @param addr - The IPv6 address
 * @returns Tuple of eight 16-bit group values
 */
export function ipv6ToWords(addr: IPv6Addr): [number, number, number, number, number, number, number, number] {
  return [
    (addr.w0 >>> 16) & 0xFFFF, addr.w0 & 0xFFFF,
    (addr.w1 >>> 16) & 0xFFFF, addr.w1 & 0xFFFF,
    (addr.w2 >>> 16) & 0xFFFF, addr.w2 & 0xFFFF,
    (addr.w3 >>> 16) & 0xFFFF, addr.w3 & 0xFFFF,
  ]
}

/**
 * Converts an IPv6 address to zero-padded colon notation (e.g. "0000:0000:...:0001").
 * @param addr - The IPv6 address
 * @returns The zero-padded string representation
 */
export function ipv6ToFixedString(addr: IPv6Addr): string {
  return _ipv6FullStr(addr, HEX4PAD_COLON, HEX4PAD_CACHE)
}

/**
 * Converts an IPv6 address to uncompressed colon notation without zero-padding (e.g. "0:0:...:1").
 * @param addr - The IPv6 address
 * @returns The uncompressed string representation
 */
export function ipv6ToNormalizedString(addr: IPv6Addr): string {
  return _ipv6FullStr(addr, HEX4_COLON, HEX4_CACHE)
}

/**
 * Converts an IPv6 address to its shortest RFC 5952 representation
 * with :: compression for the longest zero-group run.
 * @param addr - The IPv6 address
 * @returns The compressed string (e.g. "::1", "fe80::1%eth0")
 */
export function ipv6ToString(addr: IPv6Addr): string {
  const w0 = addr.w0, w1 = addr.w1, w2 = addr.w2, w3 = addr.w3
  const p0 = (w0 >>> 16) & 0xFFFF, p1 = w0 & 0xFFFF
  const p2 = (w1 >>> 16) & 0xFFFF, p3 = w1 & 0xFFFF
  const p4 = (w2 >>> 16) & 0xFFFF, p5 = w2 & 0xFFFF
  const p6 = (w3 >>> 16) & 0xFFFF, p7 = w3 & 0xFFFF

  // Find longest run of consecutive zero groups (minimum length 2)
  let bestStart = -1, bestLen = 0, curStart = -1, curLen = 0

  if (p0 === 0) { curStart = 0; curLen = 1 }
  if (p1 === 0) { if (curStart === -1) curStart = 1; curLen++; if (curLen > bestLen && curLen >= 2) { bestStart = curStart; bestLen = curLen } } else { curStart = -1; curLen = 0 }
  if (p2 === 0) { if (curStart === -1) curStart = 2; curLen++; if (curLen > bestLen && curLen >= 2) { bestStart = curStart; bestLen = curLen } } else { curStart = -1; curLen = 0 }
  if (p3 === 0) { if (curStart === -1) curStart = 3; curLen++; if (curLen > bestLen && curLen >= 2) { bestStart = curStart; bestLen = curLen } } else { curStart = -1; curLen = 0 }
  if (p4 === 0) { if (curStart === -1) curStart = 4; curLen++; if (curLen > bestLen && curLen >= 2) { bestStart = curStart; bestLen = curLen } } else { curStart = -1; curLen = 0 }
  if (p5 === 0) { if (curStart === -1) curStart = 5; curLen++; if (curLen > bestLen && curLen >= 2) { bestStart = curStart; bestLen = curLen } } else { curStart = -1; curLen = 0 }
  if (p6 === 0) { if (curStart === -1) curStart = 6; curLen++; if (curLen > bestLen && curLen >= 2) { bestStart = curStart; bestLen = curLen } } else { curStart = -1; curLen = 0 }
  if (p7 === 0) { if (curStart === -1) curStart = 7; curLen++; if (curLen > bestLen && curLen >= 2) { bestStart = curStart; bestLen = curLen } }

  if (bestLen === 0) return _ipv6FullStr(addr, HEX4_COLON, HEX4_CACHE)

  const z = _zoneIds.get(addr)
  _toStrParts[0] = p0; _toStrParts[1] = p1; _toStrParts[2] = p2; _toStrParts[3] = p3
  _toStrParts[4] = p4; _toStrParts[5] = p5; _toStrParts[6] = p6; _toStrParts[7] = p7

  let s = ''
  if (bestStart === 0) {
    s = '::'
  } else {
    for (let i = 0; i < bestStart - 1; i++) {
      s += HEX4_COLON[_toStrParts[i]!]!
    }
    s += HEX4_CACHE[_toStrParts[bestStart - 1]!]!
    s += '::'
  }

  const afterIdx = bestStart + bestLen
  for (let i = afterIdx; i < 8; i++) {
    if (i > afterIdx) s += ':'
    s += HEX4_CACHE[_toStrParts[i]!]!
  }

  if (z) s += '%' + z
  return s
}

/**
 * Extracts the embedded IPv4 address from the lower 32 bits of an IPv6 address.
 * @param addr - The IPv6 address (typically an IPv4-mapped or IPv4-compatible address)
 * @returns The packed uint32 IPv4 address
 */
export function ipv6ToIPv4(addr: IPv6Addr): number {
  return addr.w3
}
