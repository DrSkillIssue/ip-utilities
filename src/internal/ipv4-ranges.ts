import type { IPv4RangeName } from '../types.ts'

const RANGE_MASK = new Uint32Array([
  0xFFFFFFFF, 0xFFFFFF00, 0xFFFFFF00, 0xFFFFFF00,
  0xFFFFFF00, 0xFFFFFF00, 0xFFFFFF00, 0xFFFFFF00,
  0xFFFFFF00, 0xFFFF0000, 0xFFFF0000, 0xFFFE0000,
  0xFFF00000, 0xFFC00000, 0xFF000000, 0xFF000000,
  0xFF000000, 0xF0000000, 0xF0000000,
])

const RANGE_MASKED = new Uint32Array([
  0xFFFFFFFF, 0xC0AF3000, 0xC01FC400, 0xC034C100,
  0xC0000000, 0xC0000200, 0xC0586300, 0xC6336400,
  0xCB007100, 0xC0A80000, 0xA9FE0000, 0xC6120000,
  0xAC100000, 0x64400000, 0x0A000000, 0x7F000000,
  0x00000000, 0xE0000000, 0xF0000000,
])

const RANGE_NAMES: IPv4RangeName[] = [
  'broadcast', 'as112', 'as112', 'amt',
  'reserved', 'reserved', 'reserved', 'reserved',
  'reserved', 'private', 'linkLocal', 'reserved',
  'private', 'carrierGradeNat', 'private', 'loopback',
  'unspecified', 'multicast', 'reserved',
]

const RANGE_COUNT = RANGE_MASK.length

// First-octet filter: 0 = may belong to a special range, 0xFF = unicast
const FIRST_OCTET = new Uint8Array(256)
FIRST_OCTET.fill(0xFF)
for (let i = 0; i < RANGE_COUNT; i++) {
  const lo = RANGE_MASKED[i]! >>> 24
  const maskBits = Math.clz32(~RANGE_MASK[i]! >>> 0)
  const span = maskBits <= 8 ? 1 << (8 - maskBits) : 1
  for (let o = lo; o < lo + span && o < 256; o++) {
    FIRST_OCTET[o] = 0
  }
}

/**
 * Classifies a packed uint32 IPv4 address into its IANA-assigned range.
 * @param ip - Packed uint32 IP address
 * @returns The range name (e.g. "private", "loopback", "unicast")
 */
export function ipv4Range(ip: number): IPv4RangeName {
  if (FIRST_OCTET[ip >>> 24] === 0xFF) return 'unicast'
  for (let i = 0; i < RANGE_COUNT; i++) {
    if (((ip & RANGE_MASK[i]!) >>> 0) === RANGE_MASKED[i]!) return RANGE_NAMES[i]!
  }
  return 'unicast'
}

/**
 * Checks whether a packed uint32 IPv4 address is in a private range (RFC 1918).
 * @param ip - Packed uint32 IP address
 * @returns True if the address is in 10.0.0.0/8, 172.16.0.0/12, or 192.168.0.0/16
 */
export function isPrivateIPv4(ip: number): boolean {
  return (
    (ip >>> 24) === 10 ||
    (ip >>> 20) === 0xAC1 ||
    (ip >>> 16) === 0xC0A8
  )
}

/**
 * Checks whether a packed uint32 IPv4 address is a loopback address (127.0.0.0/8).
 * @param ip - Packed uint32 IP address
 * @returns True if the address is in the loopback range
 */
export function isLoopbackIPv4(ip: number): boolean {
  return (ip >>> 24) === 127
}

/**
 * Checks whether a packed uint32 IPv4 address is link-local (169.254.0.0/16).
 * @param ip - Packed uint32 IP address
 * @returns True if the address is in the link-local range
 */
export function isLinkLocalIPv4(ip: number): boolean {
  return (ip >>> 16) === 0xA9FE
}
